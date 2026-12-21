const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { listOptions, pageMeta } = require('../utils/pagination');
const Department = require('../models/Department');
const Designation = require('../models/Designation');
const Employee = require('../models/Employee');

const DETAIL_EMPLOYEE_LIMIT = 25;

function clean(input) {
  const fields = {};

  if (input.designation_name !== undefined) {
    fields.designation_name = input.designation_name.trim();
  }

  if (input.department_id !== undefined) {
    fields.department_id = input.department_id;
  }

  if (input.description !== undefined) {
    const description = input.description === null ? '' : String(input.description).trim();
    fields.description = description || null;
  }

  return fields;
}

async function assertDepartment(departmentId, connection) {
  const department = await Department.findById(departmentId, connection);

  if (!department) {
    throw new AppError('Department does not exist', 422);
  }
}

async function assertUniqueName(departmentId, name, ignoreId, connection) {
  const existing = await Designation.findByDepartmentAndName(departmentId, name, connection);

  if (existing && Number(existing.id) !== Number(ignoreId)) {
    throw new AppError('This designation already exists in the selected department', 409);
  }
}

async function list(query) {
  if (query.page || query.limit || query.sortBy || query.sort) {
    return listAdmin(query);
  }

  const rows = await Designation.list({
    departmentId: query.department_id,
    search: query.search ? String(query.search).trim() : ''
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
    return Designation.listPaged({
      ...pageOptions,
      departmentId: query.department_id || undefined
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
  const designation = await Designation.findById(id);

  if (!designation) {
    throw new AppError('Designation not found', 404);
  }

  return designation;
}

async function getDetails(id) {
  const designation = await getById(id);
  const employees = await Employee.list({
    search: '',
    designationId: Number(id),
    sort: 'name',
    order: 'ASC',
    limit: DETAIL_EMPLOYEE_LIMIT,
    offset: 0
  });

  return {
    designation,
    employees: employees.rows,
    employeeTotal: employees.total
  };
}

async function create(input) {
  const fields = clean(input);

  return withTransaction(async (connection) => {
    await assertDepartment(fields.department_id, connection);
    await assertUniqueName(fields.department_id, fields.designation_name, null, connection);
    const id = await Designation.create(fields, connection);
    return Designation.findById(id, connection);
  });
}

async function update(id, input) {
  const fields = clean(input);

  if (Object.keys(fields).length === 0) {
    throw new AppError('No fields were provided to update', 400);
  }

  return withTransaction(async (connection) => {
    const current = await Designation.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Designation not found', 404);
    }

    const departmentId = fields.department_id || current.department_id;
    const name = fields.designation_name || current.designation_name;

    if (fields.department_id && fields.department_id !== current.department_id) {
      const employees = await Employee.countByDesignation(id, connection);

      if (employees > 0) {
        throw new AppError(
          'Cannot move a designation to another department while employees are assigned to it',
          409
        );
      }

      await assertDepartment(fields.department_id, connection);
    }

    if (fields.designation_name || fields.department_id) {
      await assertUniqueName(departmentId, name, id, connection);
    }

    await Designation.update(id, fields, connection);
    return Designation.findById(id, connection);
  });
}

async function remove(id) {
  return withTransaction(async (connection) => {
    const current = await Designation.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Designation not found', 404);
    }

    const employees = await Employee.countByDesignation(id, connection);

    if (employees > 0) {
      throw new AppError(
        `Cannot delete this designation while ${employees} employee(s) are assigned to it`,
        409
      );
    }

    await Designation.remove(id, connection);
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
