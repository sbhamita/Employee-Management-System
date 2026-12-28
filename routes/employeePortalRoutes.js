const express = require('express');
const rateLimit = require('express-rate-limit');
const employeeAuthController = require('../controllers/employeeAuthController');
const employeePortalController = require('../controllers/employeePortalController');
const validateRequest = require('../middleware/validateRequest');
const { requireEmployeeAuth, rejectAdminOnEmployeeAuth } = require('../middleware/employeeAuth');
const { verifyEmployeeCsrf } = require('../middleware/employeeCsrf');
const { ensureCsrfToken } = require('../middleware/csrf');
const uploadProfile = require('../middleware/uploadEmployeeImage');
const uploadLeaveDocument = require('../middleware/uploadLeaveDocument');

const router = express.Router();

const employeeLoginRateLimit = rateLimit({
  windowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      success: false,
      message: 'Too many login attempts. Please try again later.',
      errors: []
    });
  }
});

const employeeRegisterRateLimit = rateLimit({
  windowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.EMPLOYEE_REGISTER_RATE_LIMIT_MAX) || 8,
  standardHeaders: true,
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      success: false,
      message: 'Too many registration attempts. Please try again later.',
      errors: []
    });
  }
});

const employeeResetRateLimit = rateLimit({
  windowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.EMPLOYEE_RESET_RATE_LIMIT_MAX) || 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      success: false,
      message: 'Too many password reset attempts. Please try again later.',
      errors: []
    });
  }
});

router.use(ensureCsrfToken);

router.get('/auth/csrf', employeeAuthController.csrf);
router.get('/auth/register-options', employeeAuthController.registrationOptions);
router.post(
  '/auth/register',
  employeeRegisterRateLimit,
  rejectAdminOnEmployeeAuth,
  verifyEmployeeCsrf,
  employeeAuthController.registerRules,
  validateRequest,
  employeeAuthController.register
);
router.post(
  '/auth/login',
  employeeLoginRateLimit,
  rejectAdminOnEmployeeAuth,
  verifyEmployeeCsrf,
  employeeAuthController.loginRules,
  validateRequest,
  employeeAuthController.login
);
router.post(
  '/auth/forgot-password',
  employeeResetRateLimit,
  verifyEmployeeCsrf,
  employeeAuthController.forgotRules,
  validateRequest,
  employeeAuthController.forgotPassword
);
router.post(
  '/auth/reset-password',
  employeeResetRateLimit,
  verifyEmployeeCsrf,
  employeeAuthController.resetRules,
  validateRequest,
  employeeAuthController.resetPassword
);
router.post('/auth/logout', requireEmployeeAuth, verifyEmployeeCsrf, employeeAuthController.logout);
router.get('/auth/me', requireEmployeeAuth, employeeAuthController.me);

router.use(requireEmployeeAuth);

router.get('/dashboard', employeePortalController.dashboard);
router.get('/profile', employeePortalController.profile);
router.patch('/profile', verifyEmployeeCsrf, employeePortalController.profileRules, validateRequest, employeePortalController.updateProfile);
router.post('/profile/photo', verifyEmployeeCsrf, uploadProfile, employeePortalController.uploadPhoto);
router.get('/profile/photo', employeePortalController.photo);

router.get('/attendance/summary', employeePortalController.monthRules, validateRequest, employeePortalController.attendanceSummary);
router.get('/attendance', employeePortalController.monthRules, validateRequest, employeePortalController.attendance);
router.post('/attendance/check-in', verifyEmployeeCsrf, employeePortalController.checkIn);
router.post('/attendance/check-out', verifyEmployeeCsrf, employeePortalController.checkOut);
router.post(
  '/attendance/correction-request',
  verifyEmployeeCsrf,
  uploadLeaveDocument,
  employeePortalController.correctionRules,
  validateRequest,
  employeePortalController.correctionRequest
);
router.get(
  '/attendance/corrections/:id/document',
  employeePortalController.idRules,
  validateRequest,
  employeePortalController.correctionDocument
);
router.get('/attendance/:id', employeePortalController.idRules, validateRequest, employeePortalController.attendanceById);

router.get('/leaves/balance', employeePortalController.leaveBalance);
router.get('/leaves', employeePortalController.leaves);
router.post(
  '/leaves',
  verifyEmployeeCsrf,
  uploadLeaveDocument,
  employeePortalController.leaveRules,
  validateRequest,
  employeePortalController.applyLeave
);
router.get('/leaves/:id/document', employeePortalController.idRules, validateRequest, employeePortalController.leaveDocument);
router.get('/leaves/:id', employeePortalController.idRules, validateRequest, employeePortalController.leaveById);
router.patch('/leaves/:id/cancel', verifyEmployeeCsrf, employeePortalController.idRules, validateRequest, employeePortalController.cancelLeave);

router.get('/notifications', employeePortalController.notifications);
router.patch('/notifications/read-all', verifyEmployeeCsrf, employeePortalController.markAllNotificationsRead);
router.patch('/notifications/:id/read', verifyEmployeeCsrf, employeePortalController.idRules, validateRequest, employeePortalController.markNotificationRead);

module.exports = router;
