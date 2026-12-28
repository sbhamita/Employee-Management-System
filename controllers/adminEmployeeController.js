const { validationResult } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const departmentService = require('../services/departmentService');
const designationService = require('../services/designationService');
const employeeService = require('../services/employeeService');
const employeeAuthService = require('../services/employeeAuthService');
const { peekNextEmployeeCode } = require('../utils/generateEmployeeId');
const { removeStored } = require('../utils/profileImage');
const { wantsJson, jsonError, jsonOk, jsonMissing } = require('../utils/modalResponse');

function fieldErrors(result) {
  const errors = {};

  result.array().forEach((error) => {
    if (!errors[error.path]) {
      errors[error.path] = error.msg;
    }
  });

  return errors;
}

function redirectWithFlash(req, res, type, message, location) {
  req.session.flash = { type, message };
  req.session.save(() => res.redirect(location));
}

function listFilters(query) {
  return {
    search: query.search || '',
    department_id: query.department_id || '',
    designation_id: query.designation_id || '',
    status: query.status || '',
    sort: query.sort || 'joining_date',
    order: String(query.order || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc',
    limit: query.limit || 10,
    page: query.page || 1
  };
}

function listHref(filters, overrides = {}) {
  const params = new URLSearchParams();
  const values = { ...filters, ...overrides };

  ['search', 'department_id', 'designation_id', 'status', 'sort', 'order', 'limit', 'page'].forEach((key) => {
    if (values[key] !== undefined && values[key] !== '') {
      params.set(key, String(values[key]));
    }
  });

  const text = params.toString();
  return text ? `/admin/employees?${text}` : '/admin/employees';
}

function safeReturn(value, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }

  const allowed = value === '/admin/employees' || value.startsWith('/admin/employees?');

  if (!allowed || value.includes('://') || value.includes('\\') || value.includes('\n') || value.includes('//')) {
    return fallback;
  }

  return value;
}

async function formOptions() {
  const [departments, designations] = await Promise.all([
    departmentService.list({}),
    designationService.list({})
  ]);

  return {
    departments: departments.rows,
    designations: designations.rows
  };
}

function renderMissing(res) {
  return res.status(404).render('errors/404', {
    title: 'Employee not found',
    message: 'That employee record does not exist.',
    backHref: '/admin/employees',
    backLabel: 'Back to employees'
  });
}

async function renderForm(res, { mode, title, values, errors = {}, pageError = '', employee = null }) {
  const options = await formOptions();
  const nextCode = mode === 'create' ? await peekNextEmployeeCode() : employee.employee_code;
  res.locals.activeNav = 'employees';
  return res.status(pageError || Object.keys(errors).length ? 422 : 200).render('employees/form', {
    title,
    mode,
    values,
    errors,
    pageError,
    employee,
    nextCode,
    includeEmployeeForm: true,
    ...options
  });
}

const index = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const filters = listFilters(result.isEmpty() ? req.query : {});
  const listed = await employeeService.list(result.isEmpty() ? req.query : {});
  const options = await formOptions();
  const sortOrder = (sort) => (filters.sort === sort && filters.order === 'asc' ? 'desc' : 'asc');
  res.locals.activeNav = 'employees';
  res.render('employees/list', {
    title: 'Employees',
    employees: listed.rows,
    meta: listed.meta,
    filters,
    pageError: result.isEmpty() ? '' : result.array()[0].msg,
    departments: options.departments,
    designations: options.designations,
    nextCode: await peekNextEmployeeCode(),
    listHref: listHref(filters),
    includeEmployeeForm: true,
    includeEmployeeModals: true,
    previousHref: listed.meta.page > 1 ? listHref(filters, { page: listed.meta.page - 1 }) : '',
    nextHref: listed.meta.page < listed.meta.totalPages ? listHref(filters, { page: listed.meta.page + 1 }) : '',
    sortHrefs: {
      id: listHref(filters, { sort: 'id', order: sortOrder('id'), page: 1 }),
      name: listHref(filters, { sort: 'name', order: sortOrder('name'), page: 1 }),
      joining_date: listHref(filters, { sort: 'joining_date', order: sortOrder('joining_date'), page: 1 })
    }
  });
});

const createPage = asyncHandler(async (req, res) => {
  await renderForm(res, {
    mode: 'create',
    title: 'Add employee',
    values: { employment_status: 'Active', gender: '' }
  });
});

const create = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const errors = fieldErrors(result);

  if (!result.isEmpty() || req.fileError) {
    if (req.storedProfileImage) {
      removeStored(req.storedProfileImage);
    }

    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, pageError: req.fileError || '', values: req.body });
    }

    await renderForm(res, {
      mode: 'create',
      title: 'Add employee',
      values: req.body,
      errors,
      pageError: req.fileError || ''
    });
    return;
  }

  try {
    const employee = await employeeService.create(req.body, {
      profileImage: req.storedProfileImage
    });
    const message = `${employee.first_name} ${employee.last_name} was added.`;
    if (wantsJson(req)) {
      return jsonOk(req, res, { message, redirect: safeReturn(req.body.return_to, '/admin/employees'), record: employee });
    }
    redirectWithFlash(req, res, 'success', message, `/admin/employees/${employee.id}`);
  } catch (error) {
    if (req.storedProfileImage) {
      removeStored(req.storedProfileImage);
    }

    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    await renderForm(res, {
      mode: 'create',
      title: 'Add employee',
      values: req.body,
      pageError: error.message
    });
  }
});

const show = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That employee record does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const employee = await employeeService.getById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record: employee });
    }
    res.locals.activeNav = 'employees';
    res.render('employees/show', {
      title: `${employee.first_name} ${employee.last_name}`,
      employee,
      csrfToken: res.locals.csrfToken
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That employee record does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }
});

const editPage = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That employee record does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const employee = await employeeService.getById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record: employee });
    }
    await renderForm(res, {
      mode: 'edit',
      title: `Edit ${employee.first_name} ${employee.last_name}`,
      values: employee,
      employee
    });
  } catch (error) {
    if (error.statusCode === 404) {
      renderMissing(res);
      return;
    }

    throw error;
  }
});

const update = asyncHandler(async (req, res) => {
  const employeeId = req.params.id;
  const result = validationResult(req);

  if (result.array().some((error) => error.path === 'id')) {
    if (req.storedProfileImage) {
      removeStored(req.storedProfileImage);
    }

    if (wantsJson(req)) {
      return jsonMissing(res, 'That employee record does not exist.');
    }

    renderMissing(res);
    return;
  }

  let current;

  try {
    current = await employeeService.getById(employeeId);
  } catch (error) {
    if (req.storedProfileImage) {
      removeStored(req.storedProfileImage);
    }

    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That employee record does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }

  const errors = fieldErrors(result);

  if (!result.isEmpty() || req.fileError) {
    if (req.storedProfileImage) {
      removeStored(req.storedProfileImage);
    }

    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, pageError: req.fileError || '', values: req.body });
    }

    await renderForm(res, {
      mode: 'edit',
      title: `Edit ${current.first_name} ${current.last_name}`,
      values: { ...current, ...req.body },
      errors,
      pageError: req.fileError || '',
      employee: current
    });
    return;
  }

  try {
    const employee = await employeeService.update(employeeId, req.body, {
      profileImage: req.storedProfileImage
    });

    if (req.storedProfileImage && current.profile_image && current.profile_image !== req.storedProfileImage) {
      removeStored(current.profile_image);
    }

    if (wantsJson(req)) {
      return jsonOk(req, res, {
        message: 'Employee details were saved.',
        redirect: safeReturn(req.body.return_to, '/admin/employees'),
        record: employee
      });
    }

    redirectWithFlash(req, res, 'success', 'Employee details were saved.', `/admin/employees/${employee.id}`);
  } catch (error) {
    if (req.storedProfileImage) {
      removeStored(req.storedProfileImage);
    }

    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    await renderForm(res, {
      mode: 'edit',
      title: `Edit ${current.first_name} ${current.last_name}`,
      values: { ...current, ...req.body },
      pageError: error.message,
      employee: current
    });
  }
});

const remove = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    renderMissing(res);
    return;
  }

  let current;

  try {
    current = await employeeService.getById(req.params.id);
  } catch (error) {
    if (error.statusCode === 404) {
      redirectWithFlash(req, res, 'error', 'That employee record does not exist.', '/admin/employees');
      return;
    }

    throw error;
  }

  try {
    await employeeService.remove(req.params.id);
    removeStored(current.profile_image);
    redirectWithFlash(req, res, 'success', `${current.first_name} ${current.last_name} was deleted.`, '/admin/employees');
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(
      req,
      res,
      'error',
      error.message,
      req.body.from_modal === '1' ? safeReturn(req.body.return_to, '/admin/employees') : `/admin/employees/${current.id}`
    );
  }
});

const registrations = asyncHandler(async (req, res) => {
  const rows = await employeeAuthService.listRegistrations();
  res.locals.activeNav = 'registrations';
  res.render('employees/registrations', {
    title: 'Employee registrations',
    rows
  });
});

const reviewRegistration = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    redirectWithFlash(req, res, 'error', 'That registration does not exist.', '/admin/employees/registrations');
    return;
  }

  try {
    await employeeAuthService.reviewRegistration(req.params.id, req.body.decision);
    const approved = req.body.decision === 'approve';
    redirectWithFlash(
      req,
      res,
      'success',
      approved ? 'Employee registration was approved.' : 'Employee registration was rejected.',
      '/admin/employees/registrations'
    );
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, '/admin/employees/registrations');
  }
});

const activateAccount = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    redirectWithFlash(req, res, 'error', 'That employee record does not exist.', '/admin/employees');
    return;
  }

  try {
    await employeeAuthService.activateAccount(req.params.id, req.body.password, {
      accountStatus: 'Active'
    });
    redirectWithFlash(req, res, 'success', 'Employee portal access was activated.', `/admin/employees/${req.params.id}`);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, `/admin/employees/${req.params.id}`);
  }
});

const disableAccount = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    redirectWithFlash(req, res, 'error', 'That employee record does not exist.', '/admin/employees');
    return;
  }

  try {
    await employeeAuthService.disableAccount(req.params.id);
    redirectWithFlash(req, res, 'success', 'Employee portal access was disabled.', `/admin/employees/${req.params.id}`);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    redirectWithFlash(req, res, 'error', error.message, `/admin/employees/${req.params.id}`);
  }
});

module.exports = {
  index,
  createPage,
  create,
  show,
  editPage,
  update,
  remove,
  registrations,
  reviewRegistration,
  activateAccount,
  disableAccount
};
