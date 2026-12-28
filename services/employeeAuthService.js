const crypto = require('crypto');
const bcrypt = require('bcrypt');
const AppError = require('../utils/AppError');
const EmployeeAccount = require('../models/EmployeeAccount');
const Employee = require('../models/Employee');
const Department = require('../models/Department');
const Designation = require('../models/Designation');
const EmployeeNotification = require('../models/EmployeeNotification');
const { assertStrongPassword } = require('../utils/passwordPolicy');
const { saltRounds } = require('./authService');
const { withTransaction } = require('../utils/transaction');
const { generateEmployeeCode } = require('../utils/generateEmployeeId');
const { todayIso, isRealDate } = require('../utils/attendance');
const logger = require('../utils/logger');

const LOCK_AFTER = Number(process.env.LOGIN_LOCK_AFTER) || 5;
const LOCK_MINUTES = Number(process.env.LOGIN_LOCK_MINUTES) || 15;
const RESET_MINUTES = Number(process.env.EMPLOYEE_RESET_MINUTES) || 30;
let dummyHash;

function timingHash() {
  if (!dummyHash) {
    dummyHash = bcrypt.hashSync('timing-equalizer', saltRounds());
  }

  return dummyHash;
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isLocked(employee) {
  return Boolean(employee && employee.locked_until && new Date(employee.locked_until).getTime() > Date.now());
}

function publicEmployee(employee) {
  return {
    id: employee.id,
    employee_code: employee.employee_code,
    first_name: employee.first_name,
    last_name: employee.last_name,
    name: `${employee.first_name} ${employee.last_name}`,
    email: employee.email,
    department_name: employee.department_name,
    designation_name: employee.designation_name,
    profile_image: employee.profile_image || null,
    account_status: employee.account_status,
    employment_status: employee.employment_status
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function authenticate(identifier, password) {
  const employee = await EmployeeAccount.findForLogin(identifier);
  let matches = false;

  try {
    matches = await bcrypt.compare(String(password || ''), employee && employee.password_hash ? employee.password_hash : timingHash());
  } catch (error) {
    matches = false;
  }

  if (employee && isLocked(employee)) {
    logger.warn('Locked employee login rejected', { employeeId: employee.id });
    await delay(400);
    return null;
  }

  if (employee && matches) {
    if (employee.account_status === 'Pending') {
      throw new AppError('Your registration is waiting for administrator approval.', 403);
    }

    if (employee.account_status === 'Rejected') {
      throw new AppError('This registration was rejected. Contact an administrator.', 403);
    }

    if (employee.account_status === 'Disabled' || employee.employment_status !== 'Active') {
      throw new AppError('This account cannot sign in. Contact an administrator.', 403);
    }
  }

  const allowed = employee
    && employee.password_hash
    && employee.account_status === 'Active'
    && employee.employment_status === 'Active';

  if (!allowed || !matches) {
    if (employee) {
      const attempts = Number(employee.failed_login_attempts || 0) + 1;
      const lockedUntil = attempts >= LOCK_AFTER
        ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
        : null;
      await EmployeeAccount.recordFailedLogin(employee.id, attempts, lockedUntil);
      await delay(Math.min(attempts * 150, 1200));
      logger.warn('Employee login failed', { employeeId: employee.id, attempts });
    } else {
      logger.warn('Employee login failed for an unknown account');
    }

    return null;
  }

  await EmployeeAccount.recordLogin(employee.id);
  return publicEmployee(employee);
}

async function currentEmployee(id) {
  const employee = await EmployeeAccount.findSessionEmployee(id);

  if (
    !employee
    || employee.account_status !== 'Active'
    || employee.employment_status !== 'Active'
  ) {
    return null;
  }

  return publicEmployee(employee);
}

async function registrationOptions() {
  const departments = await Department.list({ status: 'Active' });
  const designations = await Designation.list({});

  return {
    departments: departments.map((row) => ({
      id: row.id,
      name: row.department_name
    })),
    designations: designations.map((row) => ({
      id: row.id,
      department_id: row.department_id,
      name: row.designation_name
    }))
  };
}

function registrationFields(input) {
  const email = String(input.email || '').trim().toLowerCase();
  const employeeCode = String(input.employee_code || '').trim().toUpperCase();

  if (String(input.first_name || '').trim().length < 1 || String(input.first_name || '').trim().length > 80) {
    throw new AppError('First name is required and must be 80 characters or fewer.', 422);
  }

  if (String(input.last_name || '').trim().length < 1 || String(input.last_name || '').trim().length > 80) {
    throw new AppError('Last name is required and must be 80 characters or fewer.', 422);
  }

  if (!['Male', 'Female', 'Other'].includes(input.gender)) {
    throw new AppError('Choose a gender.', 422);
  }

  if (!isRealDate(input.date_of_birth) || input.date_of_birth > todayIso()) {
    throw new AppError('Enter a valid date of birth.', 422);
  }

  if (!/^[0-9+\-\s]{7,20}$/.test(String(input.phone || '').trim())) {
    throw new AppError('Enter a valid phone number.', 422);
  }

  if (String(input.address || '').trim().length < 5) {
    throw new AppError('Address must be at least 5 characters.', 422);
  }

  const accepted = input.accepted_terms === true || input.accepted_terms === 'true' || input.accepted_terms === 'on';

  if (!accepted) {
    throw new AppError('Accept the terms before registering.', 422);
  }

  try {
    assertStrongPassword(input.password);
  } catch (error) {
    throw new AppError(error.message, 422);
  }

  if (String(input.password) !== String(input.confirm_password || '')) {
    throw new AppError('Password and confirm password must match.', 422);
  }

  return {
    first_name: String(input.first_name || '').trim(),
    last_name: String(input.last_name || '').trim(),
    gender: input.gender,
    date_of_birth: input.date_of_birth,
    email,
    phone: String(input.phone || '').trim(),
    address: String(input.address || '').trim(),
    employee_code: employeeCode,
    department_id: input.department_id ? Number(input.department_id) : null,
    designation_id: input.designation_id ? Number(input.designation_id) : null,
    password: input.password
  };
}

async function assertAssignment(departmentId, designationId, connection) {
  const department = await Department.findById(departmentId, connection);
  const designation = await Designation.findById(designationId, connection);

  if (!department || department.status !== 'Active') {
    throw new AppError('Choose an active department.', 422);
  }

  if (!designation || Number(designation.department_id) !== Number(departmentId)) {
    throw new AppError('Choose a designation that belongs to the selected department.', 422);
  }
}

async function register(input) {
  const fields = registrationFields(input);
  const passwordHash = await bcrypt.hash(fields.password, saltRounds());

  return withTransaction(async (connection) => {
    const byEmail = await EmployeeAccount.findByEmail(fields.email, connection);
    const byCode = fields.employee_code
      ? await EmployeeAccount.findByCode(fields.employee_code, connection)
      : null;

    if (fields.employee_code && !byCode) {
      throw new AppError('No employee record matches that employee ID.', 404);
    }

    if (byCode && byEmail && byCode.id !== byEmail.id) {
      throw new AppError('The employee ID and email belong to different records.', 409);
    }

    if (byCode && byCode.email !== fields.email) {
      throw new AppError('The employee ID does not match the registered email.', 409);
    }

    if (byEmail && !fields.employee_code) {
      throw new AppError('An employee record already uses this email. Register with the assigned employee ID.', 409);
    }

    const existing = byCode;

    if (existing) {
      if (existing.employment_status !== 'Active') {
        throw new AppError('This employee record cannot be registered. Contact an administrator.', 403);
      }

      if (existing.account_status === 'Disabled') {
        throw new AppError('This account cannot sign in. Contact an administrator.', 403);
      }

      if (existing.account_status === 'Active' && existing.password_hash) {
        throw new AppError('This employee already has portal access. Sign in instead.', 409);
      }

      await EmployeeAccount.setPassword(existing.id, passwordHash, 'Pending', connection);
      await EmployeeNotification.create({
        employeeId: existing.id,
        type: 'registration_pending',
        title: 'Registration received',
        message: 'Your portal registration is waiting for administrator approval.'
      }, connection);

      return {
        status: 'Pending',
        employee_code: existing.employee_code,
        linked: true
      };
    }

    if (!fields.department_id || !fields.designation_id) {
      throw new AppError('Choose a department and designation for a new employee record.', 422);
    }

    await assertAssignment(fields.department_id, fields.designation_id, connection);
    const employeeCode = await generateEmployeeCode(connection);
    const employeeId = await Employee.create({
      employee_code: employeeCode,
      first_name: fields.first_name,
      last_name: fields.last_name,
      email: fields.email,
      phone: fields.phone,
      gender: fields.gender,
      date_of_birth: fields.date_of_birth,
      address: fields.address,
      department_id: fields.department_id,
      designation_id: fields.designation_id,
      joining_date: todayIso(),
      salary: 0,
      employment_status: 'Active'
    }, connection);

    await EmployeeAccount.setPassword(employeeId, passwordHash, 'Pending', connection);
    await EmployeeNotification.create({
      employeeId,
      type: 'registration_pending',
      title: 'Registration received',
      message: 'Your portal registration is waiting for administrator approval.'
    }, connection);

    return {
      status: 'Pending',
      employee_code: employeeCode,
      linked: false
    };
  });
}

async function listRegistrations() {
  return EmployeeAccount.listRegistrations();
}

async function reviewRegistration(employeeId, decision) {
  const status = decision === 'approve' ? 'Active' : decision === 'reject' ? 'Rejected' : '';

  if (!status) {
    throw new AppError('Choose approve or reject.', 422);
  }

  const employee = await EmployeeAccount.findSessionEmployee(employeeId);

  if (!employee || !employee.password_hash) {
    throw new AppError('Registration not found', 404);
  }

  if (employee.account_status === status) {
    return employee;
  }

  await EmployeeAccount.setAccountStatus(employeeId, status);
  await EmployeeNotification.create({
    employeeId,
    type: status === 'Active' ? 'registration_approved' : 'registration_rejected',
    title: status === 'Active' ? 'Registration approved' : 'Registration rejected',
    message: status === 'Active'
      ? 'Your employee portal account is approved. You can sign in.'
      : 'Your employee portal registration was rejected. Contact an administrator.'
  });

  return EmployeeAccount.findSessionEmployee(employeeId);
}

async function activateAccount(employeeId, password, { accountStatus = 'Active' } = {}) {
  try {
    assertStrongPassword(password);
  } catch (error) {
    throw new AppError(error.message, 422);
  }

  const employee = await EmployeeAccount.findSessionEmployee(employeeId);

  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const passwordHash = await bcrypt.hash(password, saltRounds());
  await EmployeeAccount.setPassword(employeeId, passwordHash, accountStatus);
  return currentEmployee(employeeId) || publicEmployee({ ...employee, account_status: accountStatus });
}

async function disableAccount(employeeId) {
  const employee = await EmployeeAccount.findSessionEmployee(employeeId);

  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  await EmployeeAccount.setAccountStatus(employeeId, 'Disabled');
}

async function requestReset(email) {
  const employee = await EmployeeAccount.findByEmail(email);
  const generic = {
    message: 'If that email is registered, password reset instructions have been sent.'
  };

  if (
    !employee
    || employee.account_status !== 'Active'
    || employee.employment_status !== 'Active'
    || !employee.password_hash
  ) {
    return generic;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
  await EmployeeAccount.createReset(employee.id, hashToken(token), expiresAt);

  const resetUrl = `${process.env.EMPLOYEE_PORTAL_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
  logger.info('Employee password reset token created', { employeeId: employee.id });

  if (process.env.NODE_ENV !== 'production') {
    logger.info('Development employee reset link', { resetUrl });
  }

  if (process.env.NODE_ENV === 'test') {
    return { ...generic, token };
  }

  return generic;
}

async function resetPassword(token, password) {
  try {
    assertStrongPassword(password);
  } catch (error) {
    throw new AppError(error.message, 422);
  }

  const reset = await EmployeeAccount.findValidReset(hashToken(String(token || '')));

  if (!reset) {
    throw new AppError('This reset link is invalid or has expired.', 422);
  }

  const passwordHash = await bcrypt.hash(password, saltRounds());
  await EmployeeAccount.setPassword(reset.employee_id, passwordHash, 'Active');
  await EmployeeAccount.markResetUsed(reset.id);
  return { employeeId: reset.employee_id };
}

module.exports = {
  authenticate,
  currentEmployee,
  publicEmployee,
  registrationOptions,
  register,
  listRegistrations,
  reviewRegistration,
  activateAccount,
  disableAccount,
  requestReset,
  resetPassword
};
