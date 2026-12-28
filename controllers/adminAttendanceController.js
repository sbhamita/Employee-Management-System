const { validationResult } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const attendanceService = require('../services/attendanceService');
const departmentService = require('../services/departmentService');
const { toCsv, attachmentName } = require('../utils/csv');
const { formatDate } = require('../utils/formatDate');
const {
  todayIso,
  isRealDate,
  isFutureDate,
  badgeClass,
  parseMonth,
  monthKey
} = require('../utils/attendance');
const { wantsJson, jsonError, jsonOk, jsonMissing, fieldErrors: modalFieldErrors } = require('../utils/modalResponse');
const Attendance = require('../models/Attendance');
const employeePortalService = require('../services/employeePortalService');

function redirectWithFlash(req, res, type, message, location) {
  req.session.flash = { type, message };
  req.session.save(() => res.redirect(location));
}

function renderMissing(res) {
  return res.status(404).render('errors/404', {
    title: 'Attendance not found',
    message: 'That attendance record does not exist.',
    backHref: '/admin/attendance/records',
    backLabel: 'Back to attendance records'
  });
}

function renderEmployeeMissing(res) {
  return res.status(404).render('errors/404', {
    title: 'Employee not found',
    message: 'That employee record does not exist.',
    backHref: '/admin/employees',
    backLabel: 'Back to employees'
  });
}

function listFilters(query) {
  return {
    search: query.search || '',
    department_id: query.department_id || '',
    status: query.status || '',
    date: query.date || '',
    from: query.from || '',
    to: query.to || '',
    sort: query.sort || 'attendance_date',
    order: String(query.order || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc',
    limit: query.limit || 10,
    page: query.page || 1
  };
}

function listHref(filters, overrides = {}) {
  const params = new URLSearchParams();
  const values = { ...filters, ...overrides };

  ['search', 'department_id', 'status', 'date', 'from', 'to', 'sort', 'order', 'limit', 'page'].forEach((key) => {
    if (values[key] !== undefined && values[key] !== '') {
      params.set(key, String(values[key]));
    }
  });

  const text = params.toString();
  return text ? `/admin/attendance/records?${text}` : '/admin/attendance/records';
}

function reportFilters(query) {
  return {
    type: query.type || 'daily',
    date: query.date || todayIso(),
    month: query.month || todayIso().slice(0, 7),
    from: query.from || `${todayIso().slice(0, 8)}01`,
    to: query.to || todayIso(),
    employee_id: query.employee_id || '',
    department_id: query.department_id || ''
  };
}

function reportHref(filters) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  });

  const text = params.toString();
  return text ? `/admin/attendance/reports?${text}` : '/admin/attendance/reports';
}

function selectedEntries(body) {
  const entries = body.entries && typeof body.entries === 'object' ? body.entries : {};

  return Object.entries(entries)
    .filter(([, value]) => value && typeof value === 'object' && (value.mark === '1' || value.mark === 'on'))
    .map(([key, value]) => ({
      employee_id: Number(String(key).replace(/^e/, '')),
      status: value.status,
      check_in: value.check_in || '',
      check_out: value.check_out || '',
      remarks: value.remarks || ''
    }));
}

async function departmentOptions() {
  const listed = await departmentService.list({});
  return listed.rows;
}

const dashboard = asyncHandler(async (req, res) => {
  const requested = req.query.date || todayIso();
  let pageError = '';
  let date = requested;

  if (!isRealDate(requested)) {
    pageError = 'Date must use YYYY-MM-DD.';
    date = todayIso();
  }

  const board = await attendanceService.dashboard(date);
  res.render('attendance/dashboard', {
    title: 'Attendance',
    pageError,
    today: todayIso(),
    ...board
  });
});

const markPage = asyncHandler(async (req, res) => {
  const requested = req.query.date || todayIso();
  const date = isRealDate(requested) ? requested : todayIso();
  const roster = await attendanceService.roster(date);
  const pageError = isRealDate(requested)
    ? roster.future
      ? 'Attendance cannot be marked for a future date.'
      : ''
    : 'Date must use YYYY-MM-DD.';

  res.render('attendance/mark', {
    title: 'Mark attendance',
    pageError,
    date,
    today: todayIso(),
    future: roster.future,
    employees: roster.employees,
    submitted: {},
    includeAttendanceMark: true
  });
});

const mark = asyncHandler(async (req, res) => {
  const date = req.body.attendance_date || '';
  const entries = selectedEntries(req.body);
  const submitted = Object.fromEntries(entries.map((entry) => [entry.employee_id, entry]));

  try {
    const saved = await attendanceService.markDay(date, entries);
    redirectWithFlash(
      req,
      res,
      'success',
      `Attendance was saved for ${saved} employee${saved === 1 ? '' : 's'}.`,
      `/admin/attendance?date=${date}`
    );
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    const safeDate = isRealDate(date) ? date : todayIso();
    const roster = await attendanceService.roster(safeDate);
    res.status(error.statusCode || 422).render('attendance/mark', {
      title: 'Mark attendance',
      pageError: error.message,
      date: safeDate,
      today: todayIso(),
      future: isFutureDate(safeDate),
      employees: roster.employees,
      submitted,
      includeAttendanceMark: true
    });
  }
});

const records = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const filters = listFilters(result.isEmpty() ? req.query : {});
  let listed = { rows: [], meta: { page: 1, limit: Number(filters.limit) || 10, total: 0, totalPages: 0 } };
  let pageError = result.isEmpty() ? '' : result.array()[0].msg;

  if (result.isEmpty()) {
    try {
      listed = await attendanceService.listAdmin(req.query);
    } catch (error) {
      if (!error.isOperational) {
        throw error;
      }

      pageError = error.message;
    }
  }

  const departments = await departmentOptions();
  const employees = await Attendance.employeeChoices();
  const sortOrder = (sort) => (filters.sort === sort && filters.order === 'asc' ? 'desc' : 'asc');

  res.render('attendance/records', {
    title: 'Attendance records',
    records: listed.rows,
    meta: listed.meta,
    filters,
    departments,
    employees,
    includeAttendanceModals: true,
    pageError,
    listHref: listHref(filters),
    previousHref: listed.meta.page > 1 ? listHref(filters, { page: listed.meta.page - 1 }) : '',
    nextHref: listed.meta.page < listed.meta.totalPages ? listHref(filters, { page: listed.meta.page + 1 }) : '',
    sortHrefs: {
      attendance_date: listHref(filters, { sort: 'attendance_date', order: sortOrder('attendance_date'), page: 1 }),
      employee: listHref(filters, { sort: 'employee', order: sortOrder('employee'), page: 1 }),
      code: listHref(filters, { sort: 'code', order: sortOrder('code'), page: 1 }),
      department: listHref(filters, { sort: 'department', order: sortOrder('department'), page: 1 }),
      status: listHref(filters, { sort: 'status', order: sortOrder('status'), page: 1 }),
      check_in: listHref(filters, { sort: 'check_in', order: sortOrder('check_in'), page: 1 })
    }
  });
});

const show = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That attendance record does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const record = await attendanceService.getAdminById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record });
    }
    res.render('attendance/show', {
      title: `Attendance ${record.attendance_date}`,
      record
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That attendance record does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }
});

const create = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const errors = modalFieldErrors(result);

  if (!result.isEmpty()) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, pageError: result.array()[0].msg, values: req.body });
    }

    redirectWithFlash(req, res, 'error', result.array()[0].msg, '/admin/attendance/records');
    return;
  }

  try {
    const created = await attendanceService.create(req.body);
    const record = await attendanceService.getAdminById(created.id);
    const message = 'Attendance record was added.';
    if (wantsJson(req)) {
      return jsonOk(req, res, { message, redirect: '/admin/attendance/records', record });
    }
    redirectWithFlash(req, res, 'success', message, `/admin/attendance/${record.id}`);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    redirectWithFlash(req, res, 'error', error.message, '/admin/attendance/records');
  }
});

const editPage = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That attendance record does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const record = await attendanceService.getAdminById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record });
    }
    res.render('attendance/form', {
      title: `Edit attendance ${record.attendance_date}`,
      record,
      values: record,
      errors: {},
      pageError: ''
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That attendance record does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }
});

function fieldErrors(result) {
  const errors = {};

  result.array().forEach((error) => {
    if (!errors[error.path]) {
      errors[error.path] = error.msg;
    }
  });

  return errors;
}

const update = asyncHandler(async (req, res) => {
  const result = validationResult(req);

  if (result.array().some((error) => error.path === 'id')) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That attendance record does not exist.');
    }
    renderMissing(res);
    return;
  }

  let current;

  try {
    current = await attendanceService.getAdminById(req.params.id);
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That attendance record does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }

  if (!result.isEmpty()) {
    if (wantsJson(req)) {
      return jsonError(res, 422, {
        errors: fieldErrors(result),
        pageError: result.array()[0].msg,
        values: req.body
      });
    }

    res.status(422).render('attendance/form', {
      title: `Edit attendance ${current.attendance_date}`,
      record: current,
      values: { ...current, ...req.body },
      errors: fieldErrors(result),
      pageError: result.array()[0].msg
    });
    return;
  }

  try {
    const record = await attendanceService.updateAdmin(req.params.id, req.body);
    if (wantsJson(req)) {
      return jsonOk(req, res, {
        message: 'Attendance details were saved.',
        redirect: '/admin/attendance/records',
        record
      });
    }
    redirectWithFlash(req, res, 'success', 'Attendance details were saved.', `/admin/attendance/${record.id}`);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    res.status(error.statusCode || 422).render('attendance/form', {
      title: `Edit attendance ${current.attendance_date}`,
      record: current,
      values: { ...current, ...req.body },
      errors: {},
      pageError: error.message
    });
  }
});

const history = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    renderEmployeeMissing(res);
    return;
  }

  const today = todayIso();
  const year = Number(req.query.year) || Number(today.slice(0, 4));
  const month = Number(req.query.month) || Number(today.slice(5, 7));
  let pageError = '';

  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    pageError = 'Choose a valid month and year.';
  }

  try {
    const details = await attendanceService.employeeHistory(
      req.params.id,
      pageError ? Number(today.slice(0, 4)) : year,
      pageError ? Number(today.slice(5, 7)) : month
    );
    res.locals.activeNav = 'employees';
    res.locals.formatDate = formatDate;
    res.locals.attendanceBadge = badgeClass;
    res.render('attendance/history', {
      title: `${details.employee.first_name} ${details.employee.last_name} attendance`,
      pageError,
      year: pageError ? Number(today.slice(0, 4)) : year,
      month: pageError ? Number(today.slice(5, 7)) : month,
      ...details
    });
  } catch (error) {
    if (error.statusCode === 404) {
      renderEmployeeMissing(res);
      return;
    }

    throw error;
  }
});

const calendar = asyncHandler(async (req, res) => {
  const parsed = parseMonth(req.query.month || todayIso().slice(0, 7));
  let pageError = parsed ? '' : 'Choose a month in YYYY-MM format.';
  const month = parsed || parseMonth(todayIso().slice(0, 7));
  const employeeId = req.query.employee_id ? Number(req.query.employee_id) : undefined;

  if (req.query.employee_id && (!Number.isInteger(employeeId) || employeeId < 1)) {
    pageError = 'Choose an employee from the list.';
  }

  try {
    const details = await attendanceService.calendar(month.year, month.month, pageError ? undefined : employeeId);
    res.render('attendance/calendar', {
      title: 'Attendance calendar',
      pageError,
      monthKey: monthKey(month.year, month.month),
      employeeId: employeeId || '',
      ...details
    });
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    const details = await attendanceService.calendar(month.year, month.month);
    res.status(error.statusCode || 422).render('attendance/calendar', {
      title: 'Attendance calendar',
      pageError: error.message,
      monthKey: monthKey(month.year, month.month),
      employeeId: '',
      ...details
    });
  }
});

const reports = asyncHandler(async (req, res) => {
  const filters = reportFilters(req.query);
  const month = parseMonth(filters.month) || parseMonth(todayIso().slice(0, 7));
  const [departments, employees] = await Promise.all([
    departmentOptions(),
    attendanceService.calendar(month.year, month.month).then((result) => result.employees)
  ]);

  try {
    const report = await attendanceService.buildReport(filters);
    res.locals.activeNav = 'attendance-reports';
    res.render('attendance/reports', {
      title: 'Attendance reports',
      pageError: '',
      filters,
      departments,
      employees,
      report,
      exportHref: reportHref(filters).replace('/admin/attendance/reports', '/admin/attendance/reports/export')
    });
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    res.locals.activeNav = 'attendance-reports';
    res.status(error.statusCode || 422).render('attendance/reports', {
      title: 'Attendance reports',
      pageError: error.message,
      filters,
      departments,
      employees,
      report: null,
      exportHref: ''
    });
  }
});

const exportCsv = asyncHandler(async (req, res) => {
  try {
    const report = await attendanceService.buildReport(req.query);
    const body = toCsv(report.columns, report.rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${attachmentName(report.filename)}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(body);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, reportHref(reportFilters(req.query)));
  }
});

const corrections = asyncHandler(async (req, res) => {
  const status = ['Pending', 'Approved', 'Rejected'].includes(req.query.status) ? req.query.status : 'Pending';
  const rows = await employeePortalService.listCorrections(status);
  res.render('attendance/corrections', {
    title: 'Attendance corrections',
    rows,
    status
  });
});

const correctionDocument = asyncHandler(async (req, res) => {
  try {
    const diskPath = await employeePortalService.adminCorrectionDocument(req.params.id);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.download(diskPath);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, '/admin/attendance/corrections');
  }
});

const reviewCorrection = asyncHandler(async (req, res) => {
  try {
    await employeePortalService.reviewCorrection(req.params.id, {
      adminId: req.session.admin.id,
      decision: req.body.decision,
      remarks: req.body.admin_remarks || ''
    });
    redirectWithFlash(req, res, 'success', 'Correction request was reviewed.', '/admin/attendance/corrections');
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, '/admin/attendance/corrections');
  }
});

module.exports = {
  dashboard,
  markPage,
  mark,
  records,
  show,
  create,
  editPage,
  update,
  history,
  calendar,
  reports,
  exportCsv,
  corrections,
  correctionDocument,
  reviewCorrection,
  badgeClass
};
