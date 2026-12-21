const { body } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const authService = require('../services/authService');
const { isProduction } = require('../config/session');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const loginRules = [
  body('email').trim().isEmail().withMessage('A valid email address is required').normalizeEmail(),
  body('password').isLength({ min: 1, max: 200 }).withMessage('Password is required')
];

const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const admin = await authService.authenticate(email, req.body.password);

  if (!admin) {
    logger.warn('API login rejected');
    throw new AppError('Invalid email or password', 401);
  }

  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });

  req.session.admin = admin;
  logger.info('API admin signed in', { adminId: admin.id, role: admin.role });

  await new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });

  return success(res, {
    message: 'Signed in successfully',
    data: admin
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
    message: 'Authenticated admin retrieved successfully',
    data: req.session.admin
  });
});

module.exports = {
  loginRules,
  login,
  logout,
  me
};
