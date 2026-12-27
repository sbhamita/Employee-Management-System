const { validationResult } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const departmentService = require('../services/departmentService');
const designationService = require('../services/designationService');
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
    sort: query.sort || 'name',
    order: String(query.order || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc',
    limit: query.limit || 10,
    page: query.page || 1
  };
}

function listHref(filters, overrides = {}) {
  const params = new URLSearchParams();
  const values = { ...filters, ...overrides };

  ['search', 'department_id', 'sort', 'order', 'limit', 'page'].forEach((key) => {
    if (values[key] !== undefined && values[key] !== '') {
      params.set(key, String(values[key]));
    }
  });

  const text = params.toString();
  return text ? `/admin/designations?${text}` : '/admin/designations';
}

function safeReturn(value, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }

  const allowed =
    value === '/admin/designations' ||
    value.startsWith('/admin/designations?') ||
    value.startsWith('/admin/designations/');

  if (!allowed || value.includes('://') || value.includes('\\') || value.includes('\n') || value.includes('//')) {
    return fallback;
  }

  return value;
}

function renderMissing(res) {
  return res.status(404).render('errors/404', {
    title: 'Designation not found',
    message: 'That designation does not exist.',
    backHref: '/admin/designations',
    backLabel: 'Back to designations'
  });
}

async function renderForm(res, { mode, title, values, errors = {}, pageError = '', designation = null }) {
  const departments = (await departmentService.list({})).rows;

  return res.status(pageError || Object.keys(errors).length ? 422 : 200).render('designations/form', {
    title,
    mode,
    values,
    errors,
    pageError,
    designation,
    departments
  });
}

const index = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const filters = listFilters(result.isEmpty() ? req.query : {});
  const [listed, departments] = await Promise.all([
    designationService.listAdmin(result.isEmpty() ? req.query : {}),
    departmentService.list({})
  ]);
  const sortOrder = (sort) => (filters.sort === sort && filters.order === 'asc' ? 'desc' : 'asc');

  res.render('designations/list', {
    title: 'Designations',
    designations: listed.rows,
    departments: departments.rows,
    meta: listed.meta,
    filters,
    pageError: result.isEmpty() ? '' : result.array()[0].msg,
    listHref: listHref(filters),
    includeDesignationModals: true,
    previousHref: listed.meta.page > 1 ? listHref(filters, { page: listed.meta.page - 1 }) : '',
    nextHref: listed.meta.page < listed.meta.totalPages ? listHref(filters, { page: listed.meta.page + 1 }) : '',
    sortHrefs: {
      id: listHref(filters, { sort: 'id', order: sortOrder('id'), page: 1 }),
      name: listHref(filters, { sort: 'name', order: sortOrder('name'), page: 1 }),
      department: listHref(filters, { sort: 'department', order: sortOrder('department'), page: 1 }),
      created_at: listHref(filters, { sort: 'created_at', order: sortOrder('created_at'), page: 1 }),
      employee_count: listHref(filters, { sort: 'employee_count', order: sortOrder('employee_count'), page: 1 })
    }
  });
});

const createPage = asyncHandler(async (req, res) => {
  const departments = (await departmentService.list({})).rows;
  const requested = req.query.department_id;
  const departmentId = departments.some((department) => String(department.id) === String(requested))
    ? String(requested)
    : '';

  await renderForm(res, {
    mode: 'create',
    title: 'Add designation',
    values: { department_id: departmentId }
  });
});

const create = asyncHandler(async (req, res) => {
  const result = validationResult(req);
  const errors = fieldErrors(result);

  if (!result.isEmpty()) {
    if (wantsJson(req)) {
      return jsonError(res, 422, { errors, values: req.body });
    }
    await renderForm(res, {
      mode: 'create',
      title: 'Add designation',
      values: req.body,
      errors
    });
    return;
  }

  try {
    const designation = await designationService.create(req.body);
    const message = `${designation.designation_name} was added.`;
    if (wantsJson(req)) {
      return jsonOk(req, res, { message, redirect: safeReturn(req.body.return_to, '/admin/designations'), record: designation });
    }
    redirectWithFlash(
      req,
      res,
      'success',
      message,
      `/admin/designations/${designation.id}`
    );
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    await renderForm(res, {
      mode: 'create',
      title: 'Add designation',
      values: req.body,
      pageError: error.message
    });
  }
});

const show = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That designation does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const details = await designationService.getDetails(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record: details.designation });
    }
    res.render('designations/show', {
      title: details.designation.designation_name,
      ...details
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That designation does not exist.');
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
      return jsonMissing(res, 'That designation does not exist.');
    }
    renderMissing(res);
    return;
  }

  try {
    const designation = await designationService.getById(req.params.id);
    if (wantsJson(req)) {
      return res.json({ ok: true, record: designation });
    }
    await renderForm(res, {
      mode: 'edit',
      title: `Edit ${designation.designation_name}`,
      values: designation,
      designation
    });
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That designation does not exist.');
      }
      renderMissing(res);
      return;
    }

    throw error;
  }
});

const update = asyncHandler(async (req, res) => {
  const designationId = req.params.id;
  const result = validationResult(req);

  if (result.array().some((error) => error.path === 'id')) {
    if (wantsJson(req)) {
      return jsonMissing(res, 'That designation does not exist.');
    }
    renderMissing(res);
    return;
  }

  let current;

  try {
    current = await designationService.getById(designationId);
  } catch (error) {
    if (error.statusCode === 404) {
      if (wantsJson(req)) {
        return jsonMissing(res, 'That designation does not exist.');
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
    await renderForm(res, {
      mode: 'edit',
      title: `Edit ${current.designation_name}`,
      values: { ...current, ...req.body },
      errors,
      designation: current
    });
    return;
  }

  try {
    const designation = await designationService.update(designationId, req.body);
    if (wantsJson(req)) {
      return jsonOk(req, res, {
        message: 'Designation details were saved.',
        redirect: safeReturn(req.body.return_to, '/admin/designations'),
        record: designation
      });
    }
    redirectWithFlash(req, res, 'success', 'Designation details were saved.', `/admin/designations/${designation.id}`);
  } catch (error) {
    if (!error.isOperational) {
      throw error;
    }

    if (wantsJson(req)) {
      return jsonError(res, error.statusCode || 422, { pageError: error.message, values: req.body });
    }

    const departmentLocked = Number(current.employee_count) > 0;
    await renderForm(res, {
      mode: 'edit',
      title: `Edit ${current.designation_name}`,
      values: {
        ...current,
        ...req.body,
        department_id: departmentLocked ? current.department_id : req.body.department_id || current.department_id
      },
      pageError: error.message,
      designation: current
    });
  }
});

const remove = asyncHandler(async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    renderMissing(res);
    return;
  }

  const fallback = `/admin/designations/${req.params.id}`;

  try {
    const current = await designationService.getById(req.params.id);

    try {
      await designationService.remove(req.params.id);
      redirectWithFlash(req, res, 'success', `${current.designation_name} was deleted.`, '/admin/designations');
    } catch (error) {
      if (!error.isOperational) {
        throw error;
      }

      redirectWithFlash(req, res, 'error', error.message, safeReturn(req.body.return_to, fallback));
    }
  } catch (error) {
    if (error.statusCode === 404) {
      redirectWithFlash(req, res, 'error', 'That designation does not exist.', '/admin/designations');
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
