const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { listOptions, pageMeta } = require('../utils/pagination');
const Employee = require('../models/Employee');
const Leave = require('../models/Leave');
const Attendance = require('../models/Attendance');
const leaveBalanceService = require('./leaveBalanceService');
const {
  ADMIN_TYPES,
  FILTER_TYPES,
  STATUSES,
  leaveDays,
  eachDate,
  isRealDate,
  todayIso,
  parseMonth,
  monthBounds,
  shiftMonth,
  monthKey,
  WEEKDAYS,
  yearOf
} = require('../utils/leave');

function clean(input) {
  const fields = {};

  ['employee_id', 'start_date', 'end_date', 'status'].forEach((key) => {
    if (input[key] !== undefined) {
      fields[key] = input[key];
    }
  });

  if (input.leave_type !== undefined) {
    fields.leave_type = String(input.leave_type).trim();
  }

  if (input.reason !== undefined) {
    fields.reason = String(input.reason).trim();
  }

  if (input.document_path !== undefined) {
    fields.document_path = input.document_path;
  }

  return fields;
}

function decorate(row) {
  if (!row) {
    return row;
  }

  return {
    ...row,
    total_days: Number(row.total_days)
  };
}

async function assertEmployee(employeeId, connection) {
  const employee = await Employee.findById(employeeId, connection);

  if (!employee) {
    throw new AppError('Employee does not exist', 422);
  }

  return employee;
}

function assertDateRange(startDate, endDate) {
  if (!isRealDate(startDate) || !isRealDate(endDate)) {
    throw new AppError('Leave dates must use YYYY-MM-DD.', 422);
  }

  if (endDate < startDate) {
    throw new AppError('end_date cannot be before start_date', 422);
  }
}

async function assertNoOverlap(employeeId, startDate, endDate, ignoreId, statuses, connection) {
  const overlap = await Leave.findOverlap(employeeId, startDate, endDate, ignoreId, statuses, connection);

  if (overlap) {
    throw new AppError(
      `This employee already has a ${overlap.status.toLowerCase()} leave from ${overlap.start_date} to ${overlap.end_date}.`,
      409
    );
  }
}

async function list(query) {
  const options = listOptions(query, 'start_date');
  const result = await Leave.list({
    ...options,
    employeeId: query.employee_id,
    leaveType: query.leave_type,
    status: query.status,
    from: query.from || query.start_date,
    to: query.to || query.end_date
  });

  return {
    rows: result.rows.map(decorate),
    meta: pageMeta({ page: options.page, limit: options.limit, total: result.total })
  };
}

async function getById(id) {
  const record = await Leave.findById(id);

  if (!record) {
    throw new AppError('Leave request not found', 404);
  }

  return decorate(record);
}

async function create(input, { adminTypesOnly = false } = {}) {
  const fields = clean(input);
  fields.status = fields.status || 'Pending';
  assertDateRange(fields.start_date, fields.end_date);

  if (!fields.leave_type) {
    throw new AppError('Leave type is required.', 422);
  }

  if (adminTypesOnly && !ADMIN_TYPES.includes(fields.leave_type)) {
    throw new AppError('Leave type must be Casual Leave, Sick Leave, Earned Leave, Unpaid Leave, or Other.', 422);
  }

  if (!fields.reason) {
    throw new AppError('Reason is required.', 422);
  }

  fields.total_days = leaveDays(fields.start_date, fields.end_date);

  return withTransaction(async (connection) => {
    const employee = await assertEmployee(fields.employee_id, connection);

    if (adminTypesOnly && employee.employment_status !== 'Active') {
      throw new AppError('Leave can be applied only for an active employee.', 422);
    }

    await assertNoOverlap(
      fields.employee_id,
      fields.start_date,
      fields.end_date,
      null,
      ['Pending', 'Approved'],
      connection
    );

    if (fields.status === 'Approved') {
      await leaveBalanceService.assertCanApprove(
        fields.employee_id,
        fields.leave_type,
        fields.start_date,
        fields.total_days,
        connection
      );
    }

    const id = await Leave.create(fields, connection);

    if (fields.status === 'Approved') {
      await leaveBalanceService.syncEmployeeYear(
        fields.employee_id,
        fields.leave_type,
        fields.start_date,
        connection
      );
    }

    return decorate(await Leave.findById(id, connection));
  });
}

async function update(id, input) {
  const fields = clean(input);

  if (Object.keys(fields).length === 0) {
    throw new AppError('No fields were provided to update', 400);
  }

  return withTransaction(async (connection) => {
    const current = await Leave.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Leave request not found', 404);
    }

    const employeeId = fields.employee_id || current.employee_id;
    const startDate = fields.start_date || current.start_date;
    const endDate = fields.end_date || current.end_date;
    const leaveType = fields.leave_type || current.leave_type;
    const nextStatus = fields.status || current.status;

    if (fields.employee_id) {
      await assertEmployee(fields.employee_id, connection);
    }

    assertDateRange(startDate, endDate);
    fields.total_days = leaveDays(startDate, endDate);

    if (nextStatus === 'Pending' || nextStatus === 'Approved') {
      await assertNoOverlap(employeeId, startDate, endDate, id, ['Pending', 'Approved'], connection);
    }

    if (nextStatus === 'Approved' && current.status !== 'Approved') {
      await leaveBalanceService.assertCanApprove(employeeId, leaveType, startDate, fields.total_days, connection);
    }

    await Leave.update(id, fields, connection);
    await leaveBalanceService.syncEmployeeYear(current.employee_id, current.leave_type, current.start_date, connection);
    await leaveBalanceService.syncEmployeeYear(employeeId, leaveType, startDate, connection);
    return decorate(await Leave.findById(id, connection));
  });
}

async function cancel(id, employeeId) {
  return withTransaction(async (connection) => {
    const current = await Leave.findById(id, connection, { lock: true });

    if (!current || Number(current.employee_id) !== Number(employeeId)) {
      throw new AppError('Leave request not found', 404);
    }

    if (current.status !== 'Pending') {
      throw new AppError('Only pending leave requests can be cancelled.', 409);
    }

    await Leave.update(id, { status: 'Cancelled' }, connection);
    return decorate(await Leave.findById(id, connection));
  });
}

async function review(id, decision, { adminId = null, remarks = '', requireRemarks = false, markAttendance = false } = {}) {
  const note = String(remarks || '').trim();

  if (note.length > 500) {
    throw new AppError('Remarks must be 500 characters or fewer.', 422);
  }

  if (decision === 'Rejected' && requireRemarks && !note) {
    throw new AppError('A rejection reason is required.', 422);
  }

  return withTransaction(async (connection) => {
    const current = await Leave.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Leave request not found', 404);
    }

    if (current.status !== 'Pending') {
      throw new AppError(`This request is already ${current.status.toLowerCase()}.`, 409);
    }

    if (decision === 'Approved') {
      await assertNoOverlap(
        current.employee_id,
        current.start_date,
        current.end_date,
        current.id,
        ['Approved'],
        connection
      );
      await leaveBalanceService.assertCanApprove(
        current.employee_id,
        current.leave_type,
        current.start_date,
        Number(current.total_days),
        connection
      );
    }

    await Leave.update(id, {
      status: decision,
      admin_remarks: note || null,
      reviewed_by: adminId,
      reviewed_at: new Date()
    }, connection);

    if (decision === 'Approved') {
      await leaveBalanceService.syncEmployeeYear(
        current.employee_id,
        current.leave_type,
        current.start_date,
        connection
      );

      if (markAttendance) {
        for (const date of eachDate(current.start_date, current.end_date)) {
          const existing = await Attendance.findByEmployeeAndDate(current.employee_id, date, connection);

          if (!existing) {
            await Attendance.create({
              employee_id: current.employee_id,
              attendance_date: date,
              status: 'Leave',
              check_in: null,
              check_out: null,
              remarks: 'Approved leave'
            }, connection);
          }
        }
      }
    }

    return decorate(await Leave.findById(id, connection));
  });
}

async function updateStatus(id, status) {
  return review(id, status, { requireRemarks: false, markAttendance: false });
}

async function remove(id) {
  return withTransaction(async (connection) => {
    const current = await Leave.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Leave request not found', 404);
    }

    await Leave.remove(id, connection);
    await leaveBalanceService.syncEmployeeYear(
      current.employee_id,
      current.leave_type,
      current.start_date,
      connection
    );
  });
}

function adminFilters(query) {
  const options = listOptions(query, 'start_date');
  const requestedLimit = Number(query.limit);
  const limit = Number.isInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 50 ? requestedLimit : 10;
  const page = Math.max(Number(query.page) || 1, 1);

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    sort: ['start_date', 'employee', 'status', 'leave_type', 'created_at'].includes(query.sort) ? query.sort : 'start_date',
    order: String(query.order || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC',
    search: query.search ? String(query.search).trim() : '',
    departmentId: query.department_id || undefined,
    leaveType: query.leave_type || undefined,
    status: query.status || undefined,
    from: query.from || undefined,
    to: query.to || undefined,
    employeeId: query.employee_id || undefined,
    year: query.year || undefined,
    month: query.month || undefined
  };
}

async function listAdmin(query) {
  const filters = adminFilters(query);

  if (filters.from && !isRealDate(filters.from)) {
    throw new AppError('From date must use YYYY-MM-DD.', 422);
  }

  if (filters.to && !isRealDate(filters.to)) {
    throw new AppError('To date must use YYYY-MM-DD.', 422);
  }

  if (filters.from && filters.to && filters.from > filters.to) {
    throw new AppError('The start date must be on or before the end date.', 422);
  }

  const result = await Leave.list(filters);
  const meta = pageMeta({ page: filters.page, limit: filters.limit, total: result.total });
  const page = meta.totalPages > 0 && filters.page > meta.totalPages ? meta.totalPages : filters.page;

  if (page !== filters.page) {
    return listAdmin({ ...query, page });
  }

  return {
    rows: result.rows.map(decorate),
    meta
  };
}

async function dashboard() {
  const today = todayIso();
  const summary = await Leave.summary(today);
  const recent = await Leave.recent(8);

  return {
    today,
    total: Number(summary.total),
    pending: Number(summary.pending),
    approved: Number(summary.approved),
    rejected: Number(summary.rejected),
    onLeave: Number(summary.on_leave),
    approvedDays: Number(summary.approved_days),
    recent: recent.map(decorate)
  };
}

async function calendar(monthValue, departmentId) {
  const month = parseMonth(monthValue);

  if (!month) {
    throw new AppError('Choose a month in YYYY-MM format.', 422);
  }

  const bounds = monthBounds(month.year, month.month);
  const rows = (await Leave.overlappingMonth(bounds.from, bounds.to, { departmentId }, null)).map(decorate);
  const byDate = {};

  rows.forEach((row) => {
    eachDate(row.start_date, row.end_date).forEach((date) => {
      if (date < bounds.from || date > bounds.to) {
        return;
      }

      if (!byDate[date]) {
        byDate[date] = [];
      }

      byDate[date].push(row);
    });
  });

  const previous = shiftMonth(month.year, month.month, -1);
  const next = shiftMonth(month.year, month.month, 1);
  const first = new Date(Date.UTC(month.year, month.month - 1, 1));
  const days = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
  const cells = [];

  for (let index = 0; index < first.getUTCDay(); index += 1) {
    cells.push({ inMonth: false });
  }

  for (let day = 1; day <= days; day += 1) {
    const iso = `${month.key}-${String(day).padStart(2, '0')}`;
    cells.push({
      inMonth: true,
      iso,
      day,
      leaves: byDate[iso] || []
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ inMonth: false });
  }

  return {
    month,
    label: bounds.label,
    previous,
    next,
    previousKey: monthKey(previous.year, previous.month),
    nextKey: monthKey(next.year, next.month),
    weekdays: WEEKDAYS,
    cells,
    rows,
    onLeave: (await Leave.onLeave(todayIso(), departmentId)).map(decorate)
  };
}

async function employeeHistory(employeeId, query) {
  const employee = await Employee.findById(employeeId);

  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const year = query.year ? Number(query.year) : '';
  const month = query.month ? Number(query.month) : '';
  const filters = {
    employeeId,
    leaveType: query.leave_type || undefined,
    status: query.status || undefined,
    year: year || undefined,
    month: year && month ? month : undefined,
    sort: 'start_date',
    order: 'DESC',
    limit: 100,
    offset: 0
  };
  const result = await Leave.list(filters);
  const rows = result.rows.map(decorate);
  const counts = rows.reduce((total, row) => {
    total.applications += 1;
    if (row.status === 'Approved') {
      total.approved += 1;
      total.approvedDays += Number(row.total_days);
    }
    if (row.status === 'Pending') {
      total.pending += 1;
    }
    if (row.status === 'Rejected') {
      total.rejected += 1;
    }
    return total;
  }, { applications: 0, approved: 0, pending: 0, rejected: 0, approvedDays: 0 });

  return {
    employee,
    rows,
    counts,
    filters: {
      leave_type: query.leave_type || '',
      status: query.status || '',
      month: month || '',
      year: year || ''
    }
  };
}

async function buildReport(query) {
  const type = ['monthly', 'employee', 'department', 'types', 'decisions', 'pending'].includes(query.type)
    ? query.type
    : 'monthly';
  const month = parseMonth(query.month);

  if (type !== 'employee' && !month) {
    throw new AppError('Choose a month in YYYY-MM format.', 422);
  }

  if (type === 'employee') {
    const employeeId = Number(query.employee_id);
    const employee = await Employee.findById(employeeId);

    if (!employee) {
      throw new AppError('Choose an employee for this report.', 422);
    }

    const from = query.from || `${todayIso().slice(0, 8)}01`;
    const to = query.to || todayIso();

    if (!isRealDate(from) || !isRealDate(to) || from > to) {
      throw new AppError('Use a valid date range.', 422);
    }

    const rows = await Leave.reportRows({ employeeId, from, to });

    return {
      type,
      title: `${employee.first_name} ${employee.last_name} leave`,
      filters: { type, employee_id: employeeId, from, to },
      columns: requestColumns(),
      rows: rows.map(reportRequest),
      filename: `leave-employee-${employee.employee_code}-${from}-to-${to}.csv`
    };
  }

  const bounds = monthBounds(month.year, month.month);
  const base = { from: bounds.from, to: bounds.to };

  if (type === 'pending') {
    const rows = await Leave.reportRows({ ...base, status: 'Pending' });
    return {
      type,
      title: `Pending leave for ${bounds.label}`,
      filters: { type, month: month.key },
      columns: requestColumns(),
      rows: rows.map(reportRequest),
      filename: `leave-pending-${month.key}.csv`
    };
  }

  const rows = (await Leave.reportRows(base)).map(decorate);

  if (type === 'monthly') {
    return {
      type,
      title: `Monthly leave for ${bounds.label}`,
      filters: { type, month: month.key },
      columns: requestColumns(),
      rows: rows.map(reportRequest),
      filename: `leave-monthly-${month.key}.csv`
    };
  }

  if (type === 'department') {
    const grouped = groupBy(rows, (row) => row.department_name);
    return {
      type,
      title: `Department leave for ${bounds.label}`,
      filters: { type, month: month.key },
      columns: summaryColumns('Department'),
      rows: grouped,
      filename: `leave-department-${month.key}.csv`
    };
  }

  if (type === 'types') {
    return {
      type,
      title: `Leave types for ${bounds.label}`,
      filters: { type, month: month.key },
      columns: summaryColumns('Leave type'),
      rows: groupBy(rows, (row) => row.leave_type),
      filename: `leave-types-${month.key}.csv`
    };
  }

  const approved = rows.filter((row) => row.status === 'Approved').length;
  const rejected = rows.filter((row) => row.status === 'Rejected').length;
  const pending = rows.filter((row) => row.status === 'Pending').length;

  return {
    type: 'decisions',
    title: `Leave decisions for ${bounds.label}`,
    filters: { type: 'decisions', month: month.key },
    columns: [
      { key: 'label', label: 'Status' },
      { key: 'requests', label: 'Requests' },
      { key: 'days', label: 'Days' }
    ],
    rows: [
      { label: 'Approved', requests: approved, days: sumDays(rows, 'Approved') },
      { label: 'Rejected', requests: rejected, days: sumDays(rows, 'Rejected') },
      { label: 'Pending', requests: pending, days: sumDays(rows, 'Pending') }
    ],
    filename: `leave-decisions-${month.key}.csv`
  };
}

function requestColumns() {
  return [
    { key: 'id', label: 'Request ID' },
    { key: 'employee_code', label: 'Employee code' },
    { key: 'name', label: 'Employee name' },
    { key: 'department_name', label: 'Department' },
    { key: 'leave_type', label: 'Leave type' },
    { key: 'start_date', label: 'Start date' },
    { key: 'end_date', label: 'End date' },
    { key: 'total_days', label: 'Total days' },
    { key: 'status', label: 'Status' },
    { key: 'reason', label: 'Reason' }
  ];
}

function summaryColumns(label) {
  return [
    { key: 'label', label },
    { key: 'requests', label: 'Requests' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'pending', label: 'Pending' },
    { key: 'approved_days', label: 'Approved days' }
  ];
}

function reportRequest(row) {
  const record = decorate(row);
  return {
    ...record,
    name: `${record.first_name} ${record.last_name}`
  };
}

function sumDays(rows, status) {
  return rows
    .filter((row) => row.status === status)
    .reduce((total, row) => total + Number(row.total_days), 0);
}

function groupBy(rows, labelFor) {
  const groups = new Map();

  rows.forEach((row) => {
    const label = labelFor(row);
    const current = groups.get(label) || {
      label,
      requests: 0,
      approved: 0,
      rejected: 0,
      pending: 0,
      approved_days: 0
    };
    current.requests += 1;
    if (row.status === 'Approved') {
      current.approved += 1;
      current.approved_days += Number(row.total_days);
    }
    if (row.status === 'Rejected') {
      current.rejected += 1;
    }
    if (row.status === 'Pending') {
      current.pending += 1;
    }
    groups.set(label, current);
  });

  return [...groups.values()].sort((left, right) => left.label.localeCompare(right.label));
}

async function formOptions() {
  const employees = await Leave.employeeChoices();
  return {
    employees: employees.filter((employee) => employee.employment_status === 'Active'),
    allEmployees: employees,
    leaveTypes: ADMIN_TYPES,
    filterTypes: FILTER_TYPES,
    statuses: STATUSES
  };
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
  remove,
  cancel,
  review,
  listAdmin,
  dashboard,
  calendar,
  employeeHistory,
  buildReport,
  formOptions,
  yearOf
};
