const { validationResult } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const departmentService = require('../services/departmentService');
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
    status: query.status || '',
    sort: query.sort || 'name',
    order: String(query.order || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc',
    limit: query.limit || 10,
    page: query.page || 1
  };
}

function listHref(filters, overrides = {}) {
  const params = new URLSearchParams();
  const values = { ...filters, ...overrides };

  ['search', 'status', 'sort', 'order', 'limit', 'page'].forEach((key) => {
    if (values[key] !== undefined && values[key] !== '') {
      params.set(key, String(values[key]));
    }
  });

  const text = params.toString();
  return text ? `/admin/departments?${text}` : '/admin/departments';
}

function safeReturn(value, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }

  const allowed =
    value === '/admin/departments' ||
    value.startsWith('/admin/departments?') ||
    value.startsWith('/admin/departments/');

  if (!allowed || value.includes('://') || value.includes('\\') || value.includes('\n') || value.includes('//')) {
    return fallback;
  }

  return value;
}

function renderMissing(res) {
  return res.status(404).render('errors/404', {
    title: 'Department not found',
    message: 'That department does not exist.',
    backHref: '/admin/departments',
    backLabel: 'Back to departments'
  });
}

function renderForm(res, { mode, title, values, errors = {}, pageError = '', department = null }) {
  return res.status(pageError || Object.keys(errors).length ? 422 : 200).render('departments/form', {
    title,
    mode,
    values,
    errors,
    pageError,
    department
  });
}

const index = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const filters = listFilters(result.isEmpty() ? req.query : {});
  const listed = await departmentService.listAdmin(result.isEmpty() ? req.query : {});
  const sortOrder = (sort) => (filters.sort === sort && filters.order === 'asc' ? 'desc' : 'asc');

  res.render('departments/list', {
    title: 'Departments',
    departments: listed.rows,
    meta: listed.meta,
    filters,
    pageError: result.isEmpty() ? '' : result.array()[0].msg,
    listHref: listHref(filters),
    includeDepartmentModals: true,
    previousHref: listed.meta.page > 1 ? listHref(filters, { page: listed.meta.page - 1 }) : '',
    nextHref: listed.meta.page < listed.meta.totalPages ? listHref(filters, { page: listed.meta.page + 1 }) : '',
    sortHrefs: {
      id: listHref(filters, { sort: 'id', order: sortOrder('id'), page: 1 }),
      name: listHref(filters, { sort: 'name', order: sortOrder('name'), page: 1 }),
      created_at: listHref(filters, { sort: 'created_at', order: sortOrder('created_at'), page: 1 }),
      employee_count: listHref(filters, { sort: 'employee_count', order: sortOrder('employee_count'), page: 1 }),
      designation_count: listHref(filters, { sort: 'designation_count', order: sortOrder('designation_count'), page: 1 })
    }
  });
});

const createPage = asyncHandler(async (req, res) => {
  renderForm(res, {
    mode: 'create',
    title: 'Add department',
    values: { status: 'Active' }
  });
});

const create = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const errors = fieldErrors(result);

  if (!result.isEmpty()) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, values: req.body });
    }
    renderForm(res, {
      mode: 'create',
      title: 'Add department',
      values: req.body,
      errors
    });
    return;
  }

  try {
    const department = await departmentService.create(req.body);
    const message = `${department.department_name} was added.`;
    if (wantsJson(req)) {
      return jsonOk(req, res, { message, redirect: safeReturn(req.body.return_to, '/admin/departments'), record: department });
    }
    redirectWithFlash(
      req,
      res,
      'success',
      message,
      `/admin/departments/${department.id}`
    );
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    renderForm(res, {
      mode: 'create',
      title: 'Add department',
      values: req.body,
      pageError: error.message
    });
  }
});

const show = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That department does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const details = await departmentService.getDetails(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record: details.department });
    }
    res.render('departments/show', {
      title: details.department.department_name,
      ...details
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That department does not exist.');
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
      return jsonMissing(res, 'That department does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const department = await departmentService.getById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record: department });
    }
    renderForm(res, {
      mode: 'edit',
      title: `Edit ${department.department_name}`,
      values: department,
      department
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That department does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }
});

const update = asyncHandler(async (req, res) => {
  const departmentId = req.params.id;
  const result = validationResult(req);

  if (result.array().some((error) => error.path === 'id')) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That department does not exist.');
    }
    renderMissing(res);
    return;
  }

  let current;

  try {
    current = await departmentService.getById(departmentId);
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That department does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }

  const errors = fieldErrors(result);

  if (!result.isEmpty()) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, values: req.body });
    }
    renderForm(res, {
      mode: 'edit',
      title: `Edit ${current.department_name}`,
      values: { ...current, ...req.body },
      errors,
      department: current
    });
    return;
  }

  try {
    const department = await departmentService.update(departmentId, req.body);
    if (wantsJson(req)) {
      return jsonOk(req, res, {
        message: 'Department details were saved.',
        redirect: safeReturn(req.body.return_to, '/admin/departments'),
        record: department
      });
    }
    redirectWithFlash(req, res, 'success', 'Department details were saved.', `/admin/departments/${department.id}`);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    renderForm(res, {
      mode: 'edit',
      title: `Edit ${current.department_name}`,
      values: { ...current, ...req.body },
      pageError: error.message,
      department: current
    });
  }
});

const remove = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    renderMissing(res);
    return;
  }

  const fallback = `/admin/departments/${req.params.id}`;

  try {
    const current = await departmentService.getById(req.params.id);

    try {
      await departmentService.remove(req.params.id);
      redirectWithFlash(req, res, 'success', `${current.department_name} was deleted.`, '/admin/departments');
    } catch (error) {
      if (!error.isOperational) {
        throw error;
      }

      redirectWithFlash(req, res, 'error', error.message, safeReturn(req.body.return_to, fallback));
    }
  } catch (error) {
    if (error.statusCode === 404) {
      redirectWithFlash(req, res, 'error', 'That department does not exist.', '/admin/departments');
      return;
    }

    throw error;
  }
});

module.exports = {
  index,
  createPage,
  create,
  show,
  editPage,
  update,
  remove
};
