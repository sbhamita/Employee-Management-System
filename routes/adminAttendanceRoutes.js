const express = require('express');
const adminAttendanceController = require('../controllers/adminAttendanceController');
const { requireRole } = require('../middleware/roleMiddleware');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');
const { formatDate } = require('../utils/formatDate');
const { adminListRules, adminUpdateRules, createRules, idRules } = require('../middleware/validators/attendanceValidator');

const router = express.Router();

router.use(ensureCsrfToken);
router.use(requireRole('admin', 'super_admin'));
router.use((req, res, next) => {
  res.locals.activeNav = 'attendance';
  res.locals.formatDate = formatDate;
  res.locals.attendanceBadge = adminAttendanceController.badgeClass;
  next();
});

router.get('/', adminAttendanceController.dashboard);
router.get('/mark', adminAttendanceController.markPage);
router.post('/mark', verifyCsrf, adminAttendanceController.mark);
router.get('/records', adminListRules, adminAttendanceController.records);
router.post('/', verifyCsrf, createRules, adminAttendanceController.create);
router.get('/calendar', adminAttendanceController.calendar);
router.get('/reports/export', adminAttendanceController.exportCsv);
router.get('/reports', adminAttendanceController.reports);
router.get('/corrections', adminAttendanceController.corrections);
router.get('/corrections/:id/document', idRules, adminAttendanceController.correctionDocument);
router.post('/corrections/:id/review', verifyCsrf, idRules, adminAttendanceController.reviewCorrection);
router.get('/:id/edit', idRules, adminAttendanceController.editPage);
router.post('/:id/update', verifyCsrf, adminUpdateRules, adminAttendanceController.update);
router.get('/:id', idRules, adminAttendanceController.show);

module.exports = router;
