const express = require('express');
const adminLeaveController = require('../controllers/adminLeaveController');
const { requireRole } = require('../middleware/roleMiddleware');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');
const uploadLeaveDocument = require('../middleware/uploadLeaveDocument');
const { formatDate } = require('../utils/formatDate');
const {
  idRules,
  adminCreateRules,
  adminUpdateRules,
  adminListRules,
  approveRules,
  rejectRules
} = require('../middleware/validators/leaveValidator');

const router = express.Router();

router.use(ensureCsrfToken);
router.use(requireRole('admin', 'super_admin'));
router.use((req, res, next) => {
  res.locals.activeNav = 'leaves';
  res.locals.formatDate = formatDate;
  res.locals.leaveStatusBadge = adminLeaveController.statusBadge;
  res.locals.leaveTypeBadge = adminLeaveController.typeBadge;
  next();
});

router.get('/', adminLeaveController.dashboard);
router.get('/create', adminLeaveController.createPage);
router.post('/', uploadLeaveDocument, verifyCsrf, adminCreateRules, adminLeaveController.create);
router.get('/requests', adminListRules, adminLeaveController.requests);
router.get('/balances', adminLeaveController.balances);
router.post('/balances/allocations', verifyCsrf, adminLeaveController.updateAllocation);
router.get('/calendar', adminLeaveController.calendar);
router.get('/reports/export', adminLeaveController.exportCsv);
router.get('/reports', (req, res, next) => {
  res.locals.activeNav = 'leave-reports';
  next();
}, adminLeaveController.reports);
router.get('/:id/document', idRules, adminLeaveController.document);
router.post('/:id/update', uploadLeaveDocument, verifyCsrf, adminUpdateRules, adminLeaveController.update);
router.post('/:id/approve', verifyCsrf, approveRules, adminLeaveController.approve);
router.post('/:id/reject', verifyCsrf, rejectRules, adminLeaveController.reject);
router.get('/:id', idRules, adminLeaveController.show);

module.exports = router;
