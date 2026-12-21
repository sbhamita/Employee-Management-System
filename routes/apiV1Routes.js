const express = require('express');
const rateLimit = require('express-rate-limit');
const employeeRoutes = require('./employeeRoutes');
const departmentRoutes = require('./departmentRoutes');
const designationRoutes = require('./designationRoutes');
const attendanceRoutes = require('./attendanceRoutes');
const leaveRoutes = require('./leaveRoutes');
const apiAuthController = require('../controllers/apiAuthController');
const apiDashboardController = require('../controllers/apiDashboardController');
const validateRequest = require('../middleware/validateRequest');
const { requireApiAuth, requireApiRole } = require('../middleware/apiAuth');
const healthController = require('../controllers/healthController');

const router = express.Router();

router.get('/health', healthController.health);

const apiLoginRateLimit = rateLimit({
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

router.post('/auth/login', apiLoginRateLimit, apiAuthController.loginRules, validateRequest, apiAuthController.login);
router.post('/auth/logout', requireApiAuth, apiAuthController.logout);
router.get('/auth/me', requireApiAuth, apiAuthController.me);

router.use(requireApiRole('admin', 'super_admin'));
router.get('/dashboard/statistics', apiDashboardController.statistics);
router.get('/dashboard/attendance-chart', apiDashboardController.attendanceChart);
router.use('/employees', employeeRoutes);
router.use('/departments', departmentRoutes);
router.use('/designations', designationRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/leaves', leaveRoutes);

module.exports = router;
