const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { listOptions, pageMeta } = require('../utils/pagination');
const Department = require('../models/Department');
const Designation = require('../models/Designation');
const Employee = require('../models/Employee');

const DETAIL_EMPLOYEE_LIMIT = 25;

function clean(input) {
  const fields = {};

  if (input.department_name !== undefined) {
    fields.department_name = input.department_name.trim();
  }

  if (input.description !== undefined) {
    const description = input.description === null ? '' : String(input.description).trim();
    fields.description = description || null;
  }

  if (input.status !== undefined) {
    fields.status = input.status;
  }

  return fields;
}

async function assertUniqueName(name, ignoreId, connection) {
  const existing = await Department.findByName(name, connection);

  if (existing && Number(existing.id) !== Number(ignoreId)) {
    throw new AppError('A department with this name already exists', 409);
  }
}

async function list(query) {
  if (query.page || query.limit || query.sortBy || query.sort) {
    return listAdmin(query);
  }

  const rows = await Department.list({
    search: query.search ? String(query.search).trim() : '',
    status: query.status
  });

  return {
    rows,
    meta: { total: rows.length }
  };
}

async function listAdmin(query) {
  const requested = { ...query, order: query.order || 'asc' };
  let options = listOptions(requested, 'name');

  async function load(pageOptions) {
    return Department.listPaged({
      ...pageOptions,
      status: query.status || ''
    });
  }

  let result = await load(options);
  let meta = pageMeta({ page: options.page, limit: options.limit, total: result.total });

  if (meta.totalPages > 0 && options.page > meta.totalPages) {
    options = {
      ...options,
      page: meta.totalPages,
      offset: (meta.totalPages - 1) * options.limit
    };
    result = await load(options);
    meta = pageMeta({ page: options.page, limit: options.limit, total: result.total });
  }

  return {
    rows: result.rows,
    meta
  };
}

async function getById(id) {
  const department = await Department.findById(id);

  if (!department) {
    throw new AppError('Department not found', 404);
  }

  return department;
}

async function getDetails(id) {
  const department = await getById(id);
  const [designations, employees] = await Promise.all([
    Designation.list({ departmentId: id }),
    Employee.list({
      search: '',
      departmentId: Number(id),
      sort: 'name',
      order: 'ASC',
      limit: DETAIL_EMPLOYEE_LIMIT,
      offset: 0
    })
  ]);

  return {
    department,
    designations,
    employees: employees.rows,
    employeeTotal: employees.total
  };
}

async function create(input) {
  const fields = clean(input);

  return withTransaction(async (connection) => {
    await assertUniqueName(fields.department_name, null, connection);
    const id = await Department.create(fields, connection);
    return Department.findById(id, connection);
  });
}

async function update(id, input) {
  const fields = clean(input);

  if (Object.keys(fields).length === 0) {
    throw new AppError('No fields were provided to update', 400);
  }

  return withTransaction(async (connection) => {
    const current = await Department.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Department not found', 404);
    }

    if (fields.department_name) {
      await assertUniqueName(fields.department_name, id, connection);
    }

    await Department.update(id, fields, connection);
    return Department.findById(id, connection);
  });
}

async function remove(id) {
  return withTransaction(async (connection) => {
    const current = await Department.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Department not found', 404);
    }

    const employees = await Employee.countByDepartment(id, connection);
    const designations = await Designation.countByDepartment(id, connection);

    if (employees > 0 || designations > 0) {
      throw new AppError(
        `Cannot delete this department while ${employees} employee(s) and ${designations} designation(s) are still linked to it`,
        409
      );
    }

    await Department.remove(id, connection);
  });
}

module.exports = {
  list,
  listAdmin,
  getById,
  getDetails,
  create,
  update,
  remove
};
