const express = require('express');
const adminDepartmentController = require('../controllers/adminDepartmentController');
const { requireRole } = require('../middleware/roleMiddleware');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');
const { formatDate } = require('../utils/formatDate');
const {
  adminListRules,
  createRules,
  idRules
} = require('../middleware/validators/departmentValidator');

const router = express.Router();

router.use(ensureCsrfToken);
router.use(requireRole('admin', 'super_admin'));
router.use((req, res, next) => {
  res.locals.activeNav = 'departments';
  res.locals.formatDate = formatDate;
  next();
});

router.get('/', adminListRules, adminDepartmentController.index);
router.get('/create', adminDepartmentController.createPage);
router.post('/', verifyCsrf, createRules, adminDepartmentController.create);
router.get('/:id/edit', idRules, adminDepartmentController.editPage);
router.post('/:id/update', verifyCsrf, [...idRules, ...createRules], adminDepartmentController.update);
router.post('/:id/delete', verifyCsrf, idRules, adminDepartmentController.remove);
router.get('/:id', idRules, adminDepartmentController.show);

module.exports = router;
