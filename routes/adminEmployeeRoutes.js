const express = require('express');
const adminEmployeeController = require('../controllers/adminEmployeeController');
const adminAttendanceController = require('../controllers/adminAttendanceController');
const adminLeaveController = require('../controllers/adminLeaveController');
const { requireRole } = require('../middleware/roleMiddleware');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');
const uploadProfile = require('../middleware/uploadEmployeeImage');
const {
  listRules,
  createRules,
  updateRules,
  idRules
} = require('../middleware/validators/employeeValidator');

const router = express.Router();

router.use(ensureCsrfToken);
router.use(requireRole('admin', 'super_admin'));

router.get('/', listRules, adminEmployeeController.index);
router.get('/registrations', adminEmployeeController.registrations);
router.post('/registrations/:id/review', verifyCsrf, idRules, adminEmployeeController.reviewRegistration);
router.get('/create', adminEmployeeController.createPage);
router.post('/', uploadProfile, verifyCsrf, createRules, adminEmployeeController.create);
router.get('/:id/edit', idRules, adminEmployeeController.editPage);
router.post('/:id/update', uploadProfile, verifyCsrf, updateRules, adminEmployeeController.update);
router.post('/:id/delete', verifyCsrf, idRules, adminEmployeeController.remove);
router.post('/:id/account', verifyCsrf, idRules, adminEmployeeController.activateAccount);
router.post('/:id/account/disable', verifyCsrf, idRules, adminEmployeeController.disableAccount);
router.get('/:id/attendance', idRules, adminAttendanceController.history);
router.get('/:id/leaves', idRules, adminLeaveController.history);
router.get('/:id', idRules, adminEmployeeController.show);

module.exports = router;
