const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { listOptions, pageMeta } = require('../utils/pagination');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const {
  isRealDate,
  isFutureDate,
  normalizeTime,
  isLate,
  timeError,
  cleanRemarks,
  score,
  monthBounds,
  shiftMonth,
  parseMonth,
  monthGrid,
  todayIso,
  WEEKDAYS
} = require('../utils/attendance');

function clean(input) {
  const fields = {};

  ['employee_id', 'attendance_date', 'status'].forEach((key) => {
    if (input[key] !== undefined) {
      fields[key] = input[key];
    }
  });

  if (input.check_in !== undefined) {
    fields.check_in = normalizeTime(input.check_in);
  }

  if (input.check_out !== undefined) {
    fields.check_out = normalizeTime(input.check_out);
  }

  if (input.remarks !== undefined) {
    const remarks = cleanRemarks(input.remarks);

    if (remarks === undefined && input.remarks !== undefined && String(input.remarks).trim()) {
      throw new AppError('Remarks must be 500 characters or fewer', 422);
    }

    fields.remarks = remarks;
  }

  return fields;
}

async function assertEmployee(employeeId, connection) {
  const employee = await Employee.findById(employeeId, connection);

  if (!employee) {
    throw new AppError('Employee does not exist', 422);
  }
}

async function assertUniqueDay(employeeId, attendanceDate, ignoreId, connection) {
  const existing = await Attendance.findByEmployeeAndDate(employeeId, attendanceDate, connection);

  if (existing && Number(existing.id) !== Number(ignoreId)) {
    throw new AppError('Attendance for this employee on this date already exists', 409);
  }
}

async function list(query) {
  const options = listOptions(query, 'attendance_date');
  const result = await Attendance.list({
    ...options,
    employeeId: query.employee_id,
    attendanceDate: query.attendance_date,
    departmentId: query.department_id,
    from: query.attendance_date ? '' : query.from || query.start_date || '',
    to: query.attendance_date ? '' : query.to || query.end_date || '',
    status: query.status
  });

  return {
    rows: result.rows,
    meta: pageMeta({ page: options.page, limit: options.limit, total: result.total })
  };
}

async function getById(id) {
  const record = await Attendance.findById(id);

  if (!record) {
    throw new AppError('Attendance record not found', 404);
  }

  return record;
}

async function create(input) {
  const fields = clean(input);

  return withTransaction(async (connection) => {
    await assertEmployee(fields.employee_id, connection);
    await assertUniqueDay(fields.employee_id, fields.attendance_date, null, connection);

    try {
      const id = await Attendance.create(fields, connection);
      return Attendance.findById(id, connection);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new AppError('Attendance for this employee on this date already exists', 409);
      }

      throw error;
    }
  });
}

async function update(id, input) {
  const fields = clean(input);

  if (Object.keys(fields).length === 0) {
    throw new AppError('No fields were provided to update', 400);
  }

  return withTransaction(async (connection) => {
    const current = await Attendance.findById(id, connection);

    if (!current) {
      throw new AppError('Attendance record not found', 404);
    }

    const employeeId = fields.employee_id || current.employee_id;
    const attendanceDate = fields.attendance_date || current.attendance_date;
    const status = fields.status || current.status;
    const checkIn = fields.check_in !== undefined ? fields.check_in : current.check_in;
    const checkOut = fields.check_out !== undefined ? fields.check_out : current.check_out;
    const message = timeError(status, checkIn, checkOut);

    if (fields.employee_id) {
      await assertEmployee(fields.employee_id, connection);
    }

    if (message) {
      throw new AppError(message, 422);
    }

    if (fields.employee_id || fields.attendance_date) {
      await assertUniqueDay(employeeId, attendanceDate, id, connection);
    }

    try {
      await Attendance.update(id, fields, connection);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new AppError('Attendance for this employee on this date already exists', 409);
      }

      throw error;
    }

    return Attendance.findById(id, connection);
  });
}

async function remove(id) {
  const current = await Attendance.findById(id);

  if (!current) {
    throw new AppError('Attendance record not found', 404);
  }

  await Attendance.remove(id);
}

function decorate(row) {
  if (!row) {
    return row;
  }

  return {
    ...row,
    late: isLate(row.check_in, row.status)
  };
}

function countsFromAggregate(row) {
  return score({
    present: row.present_days,
    absent: row.absent_days,
    half: row.half_days,
    leave: row.leave_days
  });
}

function presentAggregate(row) {
  const counts = countsFromAggregate(row);

  return {
    id: row.id,
    employee_code: row.employee_code,
    first_name: row.first_name,
    last_name: row.last_name,
    department_id: row.department_id,
    department_name: row.department_name,
    present_days: counts.present,
    absent_days: counts.absent,
    half_days: counts.half,
    leave_days: counts.leave,
    late_days: Number(row.late_days) || 0,
    percentage: counts.percentage === null ? '' : counts.percentage
  };
}

async function listAdmin(query) {
  if (query.date && !isRealDate(query.date)) {
    throw new AppError('Date must use YYYY-MM-DD.', 422);
  }

  if (query.from && !isRealDate(query.from)) {
    throw new AppError('The start date must use YYYY-MM-DD.', 422);
  }

  if (query.to && !isRealDate(query.to)) {
    throw new AppError('The end date must use YYYY-MM-DD.', 422);
  }

  if (query.from && query.to && query.from > query.to) {
    throw new AppError('The start date must be on or before the end date.', 422);
  }

  const requested = { ...query, order: query.order || 'desc' };
  let options = listOptions(requested, 'attendance_date');
  const filters = {
    ...options,
    departmentId: query.department_id || undefined,
    status: query.status || '',
    date: query.date || '',
    from: query.date ? '' : query.from || '',
    to: query.date ? '' : query.to || ''
  };

  let result = await Attendance.listAdmin(filters);
  let meta = pageMeta({ page: options.page, limit: options.limit, total: result.total });

  if (meta.totalPages > 0 && options.page > meta.totalPages) {
    options = {
      ...options,
      page: meta.totalPages,
      offset: (meta.totalPages - 1) * options.limit
    };
    result = await Attendance.listAdmin({ ...filters, ...options });
    meta = pageMeta({ page: options.page, limit: options.limit, total: result.total });
  }

  return {
    rows: result.rows.map(decorate),
    meta
  };
}

async function getAdminById(id) {
  const record = decorate(await Attendance.findAdminById(id));

  if (!record) {
    throw new AppError('Attendance record not found', 404);
  }

  return record;
}

async function dashboard(date) {
  const summaryRow = await Attendance.summaryForDate(date);
  const counts = score(
    {
      present: summaryRow.present_count,
      absent: summaryRow.absent_count,
      half: summaryRow.half_count,
      leave: summaryRow.leave_count
    },
    summaryRow.total_employees
  );
  const rows = (await Attendance.rowsForDate(date)).map(decorate);

  return {
    date,
    totalEmployees: Number(summaryRow.total_employees) || 0,
    present: counts.present,
    absent: counts.absent,
    half: counts.half,
    leave: counts.leave,
    late: Number(summaryRow.late_count) || 0,
    marked: counts.marked,
    percentage: counts.percentage,
    rows
  };
}

async function roster(date) {
  if (!isRealDate(date)) {
    throw new AppError('Attendance date must use YYYY-MM-DD.', 422);
  }

  return {
    date,
    future: isFutureDate(date),
    employees: await Attendance.rosterForDate(date)
  };
}

function entryError(entry) {
  if (!Number.isInteger(entry.employee_id) || entry.employee_id < 1) {
    return 'Each selected employee must be a valid employee.';
  }

  const checkIn = normalizeTime(entry.check_in);
  const checkOut = normalizeTime(entry.check_out);

  if (entry.check_in && checkIn === undefined) {
    return 'Check-in must use HH:MM.';
  }

  if (entry.check_out && checkOut === undefined) {
    return 'Check-out must use HH:MM.';
  }

  if (entry.remarks != null && String(entry.remarks).trim().length > 500) {
    return 'Remarks must be 500 characters or fewer.';
  }

  const message = timeError(entry.status, checkIn, checkOut);

  if (message) {
    return message;
  }

  return '';
}

async function markDay(date, entries) {
  if (!isRealDate(date)) {
    throw new AppError('Attendance date must use YYYY-MM-DD.', 422);
  }

  if (isFutureDate(date)) {
    throw new AppError('Attendance cannot be marked for a future date.', 422);
  }

  if (!Array.isArray(entries) || entries.length === 0) {
    throw new AppError('Select at least one employee.', 422);
  }

  const seen = new Set();

  entries.forEach((entry) => {
    const message = entryError(entry);

    if (message) {
      throw new AppError(message, 422);
    }

    if (seen.has(entry.employee_id)) {
      throw new AppError('Each employee can be selected only once.', 422);
    }

    seen.add(entry.employee_id);
  });

  return withTransaction(async (connection) => {
    const saved = [];

    for (const entry of entries) {
      const employee = await Employee.findById(entry.employee_id, connection);

      if (!employee) {
        throw new AppError('One of the selected employees does not exist. Nothing was saved.', 422);
      }

      if (employee.employment_status !== 'Active') {
        throw new AppError(
          `${employee.first_name} ${employee.last_name} is not active. Nothing was saved.`,
          422
        );
      }

      const existing = await Attendance.findByEmployeeAndDate(entry.employee_id, date, connection);

      if (existing) {
        throw new AppError(
          `${employee.first_name} ${employee.last_name} already has attendance on ${date}. Nothing was saved.`,
          409
        );
      }

      try {
        const id = await Attendance.create(
          {
            employee_id: entry.employee_id,
            attendance_date: date,
            status: entry.status,
            check_in: normalizeTime(entry.check_in),
            check_out: normalizeTime(entry.check_out),
            remarks: cleanRemarks(entry.remarks)
          },
          connection
        );
        saved.push(id);
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
          throw new AppError(
            `${employee.first_name} ${employee.last_name} already has attendance on ${date}. Nothing was saved.`,
            409
          );
        }

        throw error;
      }
    }

    return saved.length;
  });
}

async function updateAdmin(id, input) {
  const status = input.status;
  const checkIn = normalizeTime(input.check_in);
  const checkOut = normalizeTime(input.check_out);

  if (input.check_in && checkIn === undefined) {
    throw new AppError('Check-in must use HH:MM.', 422);
  }

  if (input.check_out && checkOut === undefined) {
    throw new AppError('Check-out must use HH:MM.', 422);
  }

  if (String(input.remarks || '').trim().length > 500) {
    throw new AppError('Remarks must be 500 characters or fewer.', 422);
  }

  const remarks = cleanRemarks(input.remarks === undefined ? null : input.remarks);

  const message = timeError(status, checkIn, checkOut);

  if (message) {
    throw new AppError(message, 422);
  }

  return withTransaction(async (connection) => {
    const current = await Attendance.findAdminById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Attendance record not found', 404);
    }

    await Attendance.update(
      id,
      {
        status,
        check_in: checkIn,
        check_out: checkOut,
        remarks
      },
      connection
    );

    return decorate(await Attendance.findAdminById(id, connection));
  });
}

async function employeeHistory(employeeId, year, month) {
  const employee = await Employee.findById(employeeId);

  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const bounds = monthBounds(year, month);
  const rows = (await Attendance.rowsForEmployee(employeeId, bounds.from, bounds.to)).map(decorate);
  const counts = rows.reduce(
    (total, row) => {
      if (row.status === 'Present') total.present += 1;
      if (row.status === 'Absent') total.absent += 1;
      if (row.status === 'Half Day') total.half += 1;
      if (row.status === 'Leave') total.leave += 1;
      if (row.late) total.late += 1;
      return total;
    },
    { present: 0, absent: 0, half: 0, leave: 0, late: 0 }
  );
  const summary = score(counts);
  const byDate = new Map(rows.map((row) => [row.attendance_date, { status: row.status }]));
  const previous = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);

  return {
    employee,
    year,
    month,
    label: bounds.label,
    previous,
    next,
    summary: { ...summary, late: counts.late },
    rows,
    weekdays: WEEKDAYS,
    cells: monthGrid(year, month, byDate)
  };
}

async function calendar(year, month, employeeId) {
  const bounds = monthBounds(year, month);
  const rows = await Attendance.calendarCounts(bounds.from, bounds.to, employeeId || null);
  const byDate = new Map();

  rows.forEach((row) => {
    const current = byDate.get(row.attendance_date) || { counts: { Present: 0, Absent: 0, 'Half Day': 0, Leave: 0 } };
    current.counts[row.status] = Number(row.total);

    if (employeeId) {
      current.status = row.status;
    }

    byDate.set(row.attendance_date, current);
  });

  const previous = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  let employee = null;

  if (employeeId) {
    employee = await Employee.findById(employeeId);

    if (!employee) {
      throw new AppError('Employee not found', 404);
    }
  }

  return {
    year,
    month,
    label: bounds.label,
    previous,
    next,
    employee,
    employees: await Attendance.employeeChoices(),
    weekdays: WEEKDAYS,
    cells: monthGrid(year, month, byDate),
    singleEmployee: Boolean(employeeId)
  };
}

const reportTypes = ['daily', 'monthly', 'employee', 'department', 'percentage'];

function percentageText(value) {
  return value === '' || value === null || value === undefined ? '' : `${value}%`;
}

async function buildReport(query) {
  const type = reportTypes.includes(query.type) ? query.type : 'daily';

  if (type === 'daily') {
    const date = query.date || todayIso();

    if (!isRealDate(date)) {
      throw new AppError('Date must use YYYY-MM-DD.', 422);
    }

    const board = await dashboard(date);

    return {
      type,
      title: `Daily attendance for ${date}`,
      filters: { type, date },
      summary: board,
      columns: [
        { key: 'employee_code', label: 'Employee code' },
        { key: 'name', label: 'Employee name' },
        { key: 'department_name', label: 'Department' },
        { key: 'designation_name', label: 'Designation' },
        { key: 'attendance_date', label: 'Date' },
        { key: 'check_in', label: 'Check-in' },
        { key: 'check_out', label: 'Check-out' },
        { key: 'status', label: 'Status' },
        { key: 'late_label', label: 'Late' },
        { key: 'remarks', label: 'Remarks' }
      ],
      rows: board.rows.map((row) => ({
        ...row,
        name: `${row.first_name} ${row.last_name}`,
        late_label: row.late ? 'Yes' : 'No',
        remarks: row.remarks || ''
      })),
      filename: `attendance-daily-${date}.csv`
    };
  }

  if (type === 'employee') {
    const employeeId = Number(query.employee_id);
    const employee = await Employee.findById(employeeId);

    if (!employee) {
      throw new AppError('Choose an employee for this report.', 422);
    }

    const from = query.from || `${todayIso().slice(0, 8)}01`;
    const to = query.to || todayIso();

    if (!isRealDate(from) || !isRealDate(to)) {
      throw new AppError('Use dates in YYYY-MM-DD format.', 422);
    }

    if (from > to) {
      throw new AppError('The start date must be on or before the end date.', 422);
    }

    const rows = (await Attendance.rowsForEmployee(employeeId, from, to)).map(decorate);
    const counts = rows.reduce(
      (total, row) => {
        if (row.status === 'Present') total.present += 1;
        if (row.status === 'Absent') total.absent += 1;
        if (row.status === 'Half Day') total.half += 1;
        if (row.status === 'Leave') total.leave += 1;
        return total;
      },
      { present: 0, absent: 0, half: 0, leave: 0 }
    );

    return {
      type,
      title: `${employee.first_name} ${employee.last_name} attendance`,
      filters: { type, employee_id: employeeId, from, to },
      summary: score(counts),
      employee,
      columns: [
        { key: 'attendance_date', label: 'Date' },
        { key: 'check_in', label: 'Check-in' },
        { key: 'check_out', label: 'Check-out' },
        { key: 'status', label: 'Status' },
        { key: 'late_label', label: 'Late' },
        { key: 'remarks', label: 'Remarks' }
      ],
      rows: rows.map((row) => ({
        ...row,
        late_label: row.late ? 'Yes' : 'No',
        remarks: row.remarks || ''
      })),
      filename: `attendance-employee-${employee.employee_code}-${from}-to-${to}.csv`
    };
  }

  const month = parseMonth(query.month);

  if (!month) {
    throw new AppError('Choose a month in YYYY-MM format.', 422);
  }

  const bounds = monthBounds(month.year, month.month);
  let departmentId = query.department_id ? Number(query.department_id) : undefined;

  if (type === 'department' && !departmentId) {
    throw new AppError('Choose a department for this report.', 422);
  }

  if (type !== 'department') {
    departmentId = undefined;
  }

  let rows = (await Attendance.aggregate({ from: bounds.from, to: bounds.to, departmentId })).map(presentAggregate);

  if (type === 'percentage') {
    rows = rows.slice().sort((left, right) => {
      const leftValue = left.percentage === '' ? -1 : Number(left.percentage);
      const rightValue = right.percentage === '' ? -1 : Number(right.percentage);
      return rightValue - leftValue || left.last_name.localeCompare(right.last_name);
    });
  }

  const columns = [
    { key: 'employee_code', label: 'Employee code' },
    { key: 'name', label: 'Employee name' },
    { key: 'department_name', label: 'Department' },
    { key: 'present_days', label: 'Present' },
    { key: 'absent_days', label: 'Absent' },
    { key: 'half_days', label: 'Half day' },
    { key: 'leave_days', label: 'Leave' },
    { key: 'late_days', label: 'Late' },
    { key: 'percentage_label', label: 'Attendance percentage' }
  ];

  const shaped = rows.map((row) => ({
    ...row,
    name: `${row.first_name} ${row.last_name}`,
    percentage_label: percentageText(row.percentage)
  }));

  const titles = {
    monthly: `Monthly attendance for ${bounds.label}`,
    department: `Department attendance for ${bounds.label}`,
    percentage: `Attendance percentage for ${bounds.label}`
  };
  const filenames = {
    monthly: `attendance-monthly-${month.key}.csv`,
    department: `attendance-department-${departmentId}-${month.key}.csv`,
    percentage: `attendance-percentage-${month.key}.csv`
  };

  return {
    type,
    title: titles[type],
    filters: { type, month: month.key, department_id: departmentId || '' },
    summary: score({
      present: shaped.reduce((sum, row) => sum + row.present_days, 0),
      absent: shaped.reduce((sum, row) => sum + row.absent_days, 0),
      half: shaped.reduce((sum, row) => sum + row.half_days, 0),
      leave: shaped.reduce((sum, row) => sum + row.leave_days, 0)
    }),
    columns,
    rows: shaped,
    filename: filenames[type]
  };
}

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
  listAdmin,
  getAdminById,
  dashboard,
  roster,
  markDay,
  updateAdmin,
  employeeHistory,
  calendar,
  buildReport
};
