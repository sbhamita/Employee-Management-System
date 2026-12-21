const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { generateEmployeeCode } = require('../utils/generateEmployeeId');
const { listOptions, pageMeta } = require('../utils/pagination');
const Department = require('../models/Department');
const Designation = require('../models/Designation');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');

const writable = [
  'first_name',
  'last_name',
  'email',
  'phone',
  'gender',
  'date_of_birth',
  'address',
  'department_id',
  'designation_id',
  'joining_date',
  'salary',
  'employment_status'
];

function clean(input) {
  const fields = {};

  writable.forEach((key) => {
    if (input[key] !== undefined) {
      fields[key] = typeof input[key] === 'string' ? input[key].trim() : input[key];
    }
  });

  return fields;
}

async function assertAssignment(departmentId, designationId, connection) {
  const department = await Department.findById(departmentId, connection);

  if (!department) {
    throw new AppError('Department does not exist', 422);
  }

  const designation = await Designation.findById(designationId, connection);

  if (!designation) {
    throw new AppError('Designation does not exist', 422);
  }

  if (Number(designation.department_id) !== Number(departmentId)) {
    throw new AppError('Designation does not belong to the selected department', 422);
  }
}

async function assertUniqueEmail(email, ignoreId, connection) {
  const existing = await Employee.findByEmail(email, connection);

  if (existing && Number(existing.id) !== Number(ignoreId)) {
    throw new AppError('An employee with this email already exists', 409);
  }
}

function isDuplicateCode(error) {
  return error.code === 'ER_DUP_ENTRY' && String(error.message).includes('employee_code');
}

function profileImagePath(profileImage) {
  if (profileImage === undefined) {
    return undefined;
  }

  if (profileImage === null || profileImage === '') {
    return null;
  }

  if (!/^uploads\/employees\/[A-Za-z0-9._-]+$/.test(profileImage)) {
    throw new AppError('Profile picture could not be stored', 422);
  }

  return profileImage;
}

async function list(query) {
  const options = listOptions(query, 'joining_date');
  const result = await Employee.list({
    ...options,
    departmentId: query.department_id,
    designationId: query.designation_id,
    status: query.status
  });

  return {
    rows: result.rows,
    meta: pageMeta({ page: options.page, limit: options.limit, total: result.total })
  };
}

async function getById(id) {
  const employee = await Employee.findById(id);

  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  return employee;
}

async function create(input, extras = {}) {
  const fields = clean(input);
  fields.employment_status = fields.employment_status || 'Active';
  const profileImage = profileImagePath(extras.profileImage);

  if (profileImage) {
    fields.profile_image = profileImage;
  }

  return withTransaction(async (connection) => {
    await assertAssignment(fields.department_id, fields.designation_id, connection);
    await assertUniqueEmail(fields.email, null, connection);

    let employeeId;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      fields.employee_code = await generateEmployeeCode(connection);

      try {
        employeeId = await Employee.create(fields, connection);
        break;
      } catch (error) {
        if (isDuplicateCode(error) && attempt < 2) {
          continue;
        }

        if (error.code === 'ER_DUP_ENTRY') {
          throw new AppError('An employee with this email already exists', 409);
        }

        throw error;
      }
    }

    return Employee.findById(employeeId, connection);
  });
}

async function update(id, input, extras = {}) {
  const fields = clean(input);
  const profileImage = profileImagePath(extras.profileImage);

  if (profileImage !== undefined) {
    fields.profile_image = profileImage;
  }

  if (Object.keys(fields).length === 0) {
    throw new AppError('No fields were provided to update', 400);
  }

  return withTransaction(async (connection) => {
    const current = await Employee.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Employee not found', 404);
    }

    const departmentId = fields.department_id || current.department_id;
    const designationId = fields.designation_id || current.designation_id;

    if (fields.department_id || fields.designation_id) {
      await assertAssignment(departmentId, designationId, connection);
    }

    if (fields.email) {
      await assertUniqueEmail(fields.email, id, connection);
    }

    await Employee.update(id, fields, connection);
    return Employee.findById(id, connection);
  });
}

async function remove(id) {
  await withTransaction(async (connection) => {
    const current = await Employee.findById(id, connection, { lock: true });

    if (!current) {
      throw new AppError('Employee not found', 404);
    }

    const attendance = await Attendance.countByEmployee(id, connection);
    const leaves = await Leave.countByEmployee(id, connection);

    if (attendance > 0 || leaves > 0) {
      throw new AppError(
        `Cannot delete this employee while ${attendance} attendance record(s) and ${leaves} leave record(s) exist. Remove those records first.`,
        409
      );
    }

    await Employee.remove(id, connection);
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  remove
};
