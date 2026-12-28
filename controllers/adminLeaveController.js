const fs = require('fs');
const { validationResult } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const leaveService = require('../services/leaveService');
const leaveBalanceService = require('../services/leaveBalanceService');
const departmentService = require('../services/departmentService');
const { documentDiskPath } = require('../middleware/uploadLeaveDocument');
const { toCsv, attachmentName } = require('../utils/csv');
const { statusBadge, typeBadge, todayIso } = require('../utils/leave');
const { wantsJson, jsonError, jsonOk, jsonMissing } = require('../utils/modalResponse');
const AppError = require('../utils/AppError');
const employeePortalService = require('../services/employeePortalService');

function redirectWithFlash(req, res, type, message, location) {
  req.session.flash = { type, message };
  req.session.save(() => res.redirect(location));
}

function renderMissing(res) {
  return res.status(404).render('errors/404', {
    title: 'Leave request not found',
    message: 'That leave request does not exist.',
    backHref: '/admin/leaves/requests',
    backLabel: 'Back to leave requests'
  });
}

function firstError(req) {
  const result = validationResult(req);
  return result.isEmpty() ? '' : result.array()[0].msg;
}

function fieldErrors(result) {
  const errors = {};

  result.array().forEach((error) => {
    if (!errors[error.path]) {
      errors[error.path] = error.msg;
    }
  });

  return errors;
}

async function departmentOptions() {
  const listed = await departmentService.list({});
  return listed.rows;
}

function listFilters(query) {
  return {
    search: query.search || '',
    department_id: query.department_id || '',
    leave_type: query.leave_type || '',
    status: query.status || '',
    from: query.from || '',
    to: query.to || '',
    sort: query.sort || 'start_date',
    order: String(query.order || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc',
    limit: query.limit || 10,
    page: query.page || 1
  };
}

function listHref(filters, overrides = {}) {
  const params = new URLSearchParams();
  const values = { ...filters, ...overrides };

  ['search', 'department_id', 'leave_type', 'status', 'from', 'to', 'sort', 'order', 'limit', 'page'].forEach((key) => {
    if (values[key] !== undefined && values[key] !== '') {
      params.set(key, String(values[key]));
    }
  });

  const text = params.toString();
  return text ? `/admin/leaves/requests?${text}` : '/admin/leaves/requests';
}

function reportFilters(query) {
  return {
    type: query.type || 'monthly',
    month: query.month || todayIso().slice(0, 7),
    employee_id: query.employee_id || '',
    from: query.from || `${todayIso().slice(0, 8)}01`,
    to: query.to || todayIso()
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
  return text ? `/admin/leaves/reports?${text}` : '/admin/leaves/reports';
}

const dashboard = asyncHandler(async (req, res) => {
  const board = await leaveService.dashboard();
  res.render('leaves/dashboard', {
    title: 'Leave management',
    ...board
  });
});

const createPage = asyncHandler(async (req, res) => {
  const options = await leaveService.formOptions();
  res.render('leaves/form', {
    title: 'Apply for leave',
    pageError: '',
    errors: {},
    values: {
      employee_id: req.query.employee_id || '',
      leave_type: '',
      start_date: todayIso(),
      end_date: todayIso(),
      reason: ''
    },
    ...options
  });
});

const create = asyncHandler(async (req, res) => {
  const options = await leaveService.formOptions();
  const values = {
    employee_id: req.body.employee_id || '',
    leave_type: req.body.leave_type || '',
    start_date: req.body.start_date || '',
    end_date: req.body.end_date || '',
    reason: req.body.reason || ''
  };
  const result = validationResult(req);
  const errors = fieldErrors(result);
  const pageError = req.fileError || '';

  if (!result.isEmpty() || pageError) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, pageError: pageError || firstError(req), values });
    }
    return res.status(422).render('leaves/form', {
      title: 'Apply for leave',
      pageError: pageError || firstError(req),
      errors,
      values,
      ...options
    });
  }

  try {
    const record = await leaveService.create({
      ...req.body,
      document_path: req.storedLeaveDocument || null
    }, { adminTypesOnly: true });
    if (wantsJson(req)) {
      return jsonOk(req, res, {
        message: 'Leave request was submitted.',
        redirect: '/admin/leaves/requests',
        record
      });
    }
    redirectWithFlash(req, res, 'success', 'Leave request was submitted.', `/admin/leaves/${record.id}`);
  } catch (error) {
    if (req.file) {
      fs.rmSync(req.file.path, { force: true });
    }

    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values });
    }

    res.status(error.statusCode || 422).render('leaves/form', {
      title: 'Apply for leave',
      pageError: error.message,
      errors: {},
      values,
      ...options
    });
  }
});

const requests = asyncHandler(async (req, res) => {
  const filters = listFilters(req.query);
  const pageError = firstError(req);
  let listed = { rows: [], meta: { page: 1, limit: Number(filters.limit) || 10, total: 0, totalPages: 0 } };

  if (!pageError) {
    try {
      listed = await leaveService.listAdmin(req.query);
    } catch (error) {
      if (!error.isOperational) {
        throw error;
      }

      return res.status(error.statusCode || 422).render('leaves/requests', {
        title: 'Leave requests',
        records: [],
        meta: listed.meta,
        filters,
        departments: await departmentOptions(),
        options: await leaveService.formOptions(),
        pageError: error.message,
        listHref: listHref(filters),
        includeLeaveModals: true,
        previousHref: '',
        nextHref: '',
        sortHrefs: {}
      });
    }
  }

  const sortOrder = (sort) => (filters.sort === sort && filters.order === 'asc' ? 'desc' : 'asc');

  res.render('leaves/requests', {
    title: 'Leave requests',
    records: listed.rows,
    meta: listed.meta,
    filters,
    departments: await departmentOptions(),
    options: await leaveService.formOptions(),
    pageError,
    listHref: listHref(filters),
    includeLeaveModals: true,
    previousHref: listed.meta.page > 1 ? listHref(filters, { page: listed.meta.page - 1 }) : '',
    nextHref: listed.meta.page < listed.meta.totalPages ? listHref(filters, { page: listed.meta.page + 1 }) : '',
    sortHrefs: {
      employee: listHref(filters, { sort: 'employee', order: sortOrder('employee'), page: 1 }),
      leave_type: listHref(filters, { sort: 'leave_type', order: sortOrder('leave_type'), page: 1 }),
      start_date: listHref(filters, { sort: 'start_date', order: sortOrder('start_date'), page: 1 }),
      status: listHref(filters, { sort: 'status', order: sortOrder('status'), page: 1 }),
      created_at: listHref(filters, { sort: 'created_at', order: sortOrder('created_at'), page: 1 })
    }
  });
});

const show = asyncHandler(async (req, res) => {
  try {
    const record = await leaveService.getById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record });
    }
    res.render('leaves/show', {
      title: 'Leave request',
      record,
      pageError: ''
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That leave request does not exist.');
      }
      return renderMissing(res);
    }

    throw error;
  }
});

const update = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const errors = fieldErrors(result);
  const values = {
    employee_id: req.body.employee_id || '',
    leave_type: req.body.leave_type || '',
    start_date: req.body.start_date || '',
    end_date: req.body.end_date || '',
    reason: req.body.reason || ''
  };

  if (!result.isEmpty()) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, pageError: firstError(req), values });
    }
    redirectWithFlash(req, res, 'error', firstError(req), `/admin/leaves/${req.params.id}`);
    return;
  }

  try {
    const current = await leaveService.getById(req.params.id);
    if (current.status !== 'Pending') {
      throw new AppError('Only pending leave requests can be edited.', 422);
    }

    const record = await leaveService.update(req.params.id, {
      employee_id: req.body.employee_id,
      leave_type: req.body.leave_type,
      start_date: req.body.start_date,
      end_date: req.body.end_date,
      reason: req.body.reason
    });

    if (wantsJson(req)) {
      return jsonOk(req, res, {
        message: 'Leave request was updated.',
        redirect: '/admin/leaves/requests',
        record
      });
    }

    redirectWithFlash(req, res, 'success', 'Leave request was updated.', `/admin/leaves/${record.id}`);
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That leave request does not exist.');
      }
      return renderMissing(res);
    }

    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values });
    }

    redirectWithFlash(req, res, 'error', error.message, `/admin/leaves/${req.params.id}`);
  }
});

async function decide(req, res, decision) {
  const pageError = firstError(req);

  if (pageError) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors: fieldErrors(validationResult(req)), pageError });
    }

    try {
      const record = await leaveService.getById(req.params.id);
      return res.status(422).render('leaves/show', {
        title: 'Leave request',
        record,
        pageError
      });
    } catch (error) {
      if (error.statusCode === 404) {
        return renderMissing(res);
      }

      throw error;
    }
  }

  try {
    await leaveService.review(req.params.id, decision, {
      adminId: req.session.admin.id,
      remarks: req.body.admin_remarks || '',
      requireRemarks: decision === 'Rejected',
      markAttendance: decision === 'Approved'
    });
    const reviewed = await leaveService.getById(req.params.id);
    await employeePortalService.notifyLeaveDecision(reviewed, decision);
    const message = decision === 'Approved' ? 'Leave request was approved.' : 'Leave request was rejected.';
    if (wantsJson(req)) {
      return jsonOk(req, res, { message, redirect: '/admin/leaves/requests' });
    }
    redirectWithFlash(
      req,
      res,
      'success',
      message,
      `/admin/leaves/${req.params.id}`
    );
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That leave request does not exist.');
      }
      return renderMissing(res);
    }

    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message });
    }

    const record = await leaveService.getById(req.params.id);
    res.status(error.statusCode || 422).render('leaves/show', {
      title: 'Leave request',
      record,
      pageError: error.message
    });
  }
}

const approve = asyncHandler(async (req, res) => decide(req, res, 'Approved'));
const reject = asyncHandler(async (req, res) => decide(req, res, 'Rejected'));

const balances = asyncHandler(async (req, res) => {
  const options = await leaveService.formOptions();
  let pageError = '';
  let board = { year: new Date().getFullYear(), balances: [], unpaid: [], allocations: [] };

  try {
    board = await leaveBalanceService.list(req.query);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    pageError = error.message;
  }

  res.render('leaves/balances', {
    title: 'Leave balances',
    pageError,
    filters: {
      year: req.query.year || board.year,
      employee_id: req.query.employee_id || '',
      leave_type: req.query.leave_type || ''
    },
    employees: options.allEmployees,
    ...board
  });
});

const updateAllocation = asyncHandler(async (req, res) => {
  try {
    const saved = await leaveBalanceService.updateAllocation(req.body);
    redirectWithFlash(
      req,
      res,
      'success',
      `${saved.leave_type} allocation for ${saved.year} is now ${saved.allocated_days} day(s).`,
      `/admin/leaves/balances?year=${saved.year}`
    );
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, `/admin/leaves/balances?year=${req.body.year || ''}`);
  }
});

const history = asyncHandler(async (req, res) => {
  try {
    const historyPage = await leaveService.employeeHistory(req.params.id, req.query);
    res.locals.activeNav = 'employees';
    res.locals.formatDate = require('../utils/formatDate').formatDate;
    res.locals.leaveStatusBadge = statusBadge;
    res.render('leaves/history', {
      title: 'Leave history',
      pageError: '',
      ...historyPage
    });
  } catch (error) {
    if (error.statusCode === 404) {
      return res.status(404).render('errors/404', {
        title: 'Employee not found',
        message: 'That employee record does not exist.',
        backHref: '/admin/employees',
        backLabel: 'Back to employees'
      });
    }

    throw error;
  }
});

const calendar = asyncHandler(async (req, res) => {
  const departments = await departmentOptions();
  let pageError = '';
  let board;

  try {
    board = await leaveService.calendar(req.query.month, req.query.department_id || undefined);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    pageError = error.message;
    board = await leaveService.calendar(todayIso().slice(0, 7), undefined);
  }

  res.render('leaves/calendar', {
    title: 'Leave calendar',
    pageError,
    departments,
    departmentId: req.query.department_id || '',
    ...board
  });
});

const reports = asyncHandler(async (req, res) => {
  const filters = reportFilters(req.query);
  const options = await leaveService.formOptions();
  let pageError = '';
  let report = null;

  try {
    report = await leaveService.buildReport(filters);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    pageError = error.message;
  }

  const exportParams = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      exportParams.set(key, String(value));
    }
  });

  res.render('leaves/reports', {
    title: 'Leave reports',
    pageError,
    filters,
    employees: options.allEmployees,
    report,
    exportHref: report ? `/admin/leaves/reports/export?${exportParams.toString()}` : ''
  });
});

const exportCsv = asyncHandler(async (req, res) => {
  try {
    const report = await leaveService.buildReport(reportFilters(req.query));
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

const document = asyncHandler(async (req, res) => {
  const record = await leaveService.getById(req.params.id);

  if (!record.document_path) {
    return renderMissing(res);
  }

  const diskPath = documentDiskPath(record.document_path);

  if (!diskPath || !fs.existsSync(diskPath)) {
    return renderMissing(res);
  }

  res.download(diskPath);
});

module.exports = {
  dashboard,
  createPage,
  create,
  requests,
  show,
  update,
  approve,
  reject,
  balances,
  updateAllocation,
  history,
  calendar,
  reports,
  exportCsv,
  document,
  statusBadge,
  typeBadge
};
