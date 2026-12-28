const { body } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const employeeAuthService = require('../services/employeeAuthService');
const { ensureCsrfToken, rotateCsrfToken } = require('../middleware/csrf');
const { isProduction, sessionMaxAge, rememberMaxAge } = require('../config/session');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const loginRules = [
  body('identifier')
    .trim()
    .isLength({ min: 3, max: 255 })
    .withMessage('Employee ID or email is required'),
  body('password').isLength({ min: 1, max: 200 }).withMessage('Password is required')
];

const forgotRules = [
  body('email').trim().isEmail().withMessage('A valid email address is required').normalizeEmail()
];

const resetRules = [
  body('token').trim().isLength({ min: 32, max: 128 }).withMessage('Reset token is required'),
  body('password').isLength({ min: 10, max: 200 }).withMessage('Password must be between 10 and 200 characters')
];

const registerRules = [
  body('first_name').trim().isLength({ min: 1, max: 80 }).withMessage('First name is required'),
  body('last_name').trim().isLength({ min: 1, max: 80 }).withMessage('Last name is required'),
  body('gender').isIn(['Male', 'Female', 'Other']).withMessage('Choose a gender'),
  body('date_of_birth').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date of birth must use YYYY-MM-DD'),
  body('email').trim().isEmail().withMessage('A valid email address is required').normalizeEmail(),
  body('phone').trim().isLength({ min: 7, max: 20 }).withMessage('Enter a valid phone number'),
  body('address').trim().isLength({ min: 5, max: 255 }).withMessage('Address must be between 5 and 255 characters'),
  body('employee_code').optional({ values: 'falsy' }).trim().isLength({ min: 3, max: 20 }).withMessage('Employee ID is invalid'),
  body('department_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Department is invalid'),
  body('designation_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Designation is invalid'),
  body('password').isLength({ min: 10, max: 200 }).withMessage('Password must be between 10 and 200 characters'),
  body('confirm_password').custom((value, { req }) => value === req.body.password).withMessage('Password and confirm password must match'),
  body('accepted_terms').custom((value) => value === true || value === 'true' || value === 'on').withMessage('Accept the terms before registering')
];

const csrf = asyncHandler(async (req, res) => {
  await new Promise((resolve, reject) => {
    ensureCsrfToken(req, res, (error) => (error ? reject(error) : resolve()));
  });

  await new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });

  return success(res, {
    message: 'CSRF token issued',
    data: { csrfToken: req.session.csrfToken }
  });
});

const registrationOptions = asyncHandler(async (req, res) => {
  const data = await employeeAuthService.registrationOptions();
  return success(res, {
    message: 'Registration options retrieved successfully',
    data
  });
});

const register = asyncHandler(async (req, res) => {
  const data = await employeeAuthService.register(req.body);
  return success(res, {
    statusCode: 201,
    message: 'Registration received. An administrator must approve the account before you can sign in.',
    data
  });
});

const login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || '').trim();
  const remembered = req.body.remember === true || req.body.remember === 'true' || req.body.remember === 'on';
  const employee = await employeeAuthService.authenticate(identifier, req.body.password);

  if (!employee) {
    logger.warn('Employee API login rejected');
    throw new AppError('Invalid employee ID, email, or password', 401);
  }

  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });

  req.session.employee = employee;
  rotateCsrfToken(req);
  req.session.cookie.maxAge = remembered ? rememberMaxAge : sessionMaxAge;
  logger.info('Employee signed in', { employeeId: employee.id });

  await new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });

  return success(res, {
    message: 'Signed in successfully',
    data: {
      employee,
      csrfToken: req.session.csrfToken
    }
  });
});

const logout = asyncHandler(async (req, res) => {
  await new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });

  res.clearCookie('ems.sid', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction
  });

  return success(res, {
    message: 'Signed out successfully'
  });
});

const me = asyncHandler(async (req, res) => {
  return success(res, {
    message: 'Authenticated employee retrieved successfully',
    data: req.employee
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const result = await employeeAuthService.requestReset(String(req.body.email || '').trim().toLowerCase());
  return success(res, {
    message: result.message
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  await employeeAuthService.resetPassword(req.body.token, req.body.password);

  if (req.session) {
    await new Promise((resolve, reject) => {
      req.session.destroy((error) => (error ? reject(error) : resolve()));
    });
    res.clearCookie('ems.sid', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction
    });
  }

  return success(res, {
    message: 'Password updated. Sign in with your new password.'
  });
});

module.exports = {
  loginRules,
  forgotRules,
  resetRules,
  registerRules,
  csrf,
  registrationOptions,
  register,
  login,
  logout,
  me,
  forgotPassword,
  resetPassword
};
