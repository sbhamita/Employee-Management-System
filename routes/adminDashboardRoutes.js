const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { requireRole } = require('../middleware/roleMiddleware');
const { ensureCsrfToken } = require('../middleware/csrf');

const router = express.Router();

router.use(ensureCsrfToken);
router.use(requireRole('admin', 'super_admin'));

router.get('/dashboard', dashboardController.index);
router.get('/dashboard/statistics', dashboardController.statistics);
router.get('/dashboard/employee-chart', dashboardController.employeeChart);
router.get('/dashboard/attendance-chart', dashboardController.attendanceChart);
router.get('/profile', dashboardController.profile);
router.get('/settings', requireRole('super_admin'), dashboardController.settings);

module.exports = router;
