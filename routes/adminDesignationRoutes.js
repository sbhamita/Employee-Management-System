const express = require('express');
const adminDesignationController = require('../controllers/adminDesignationController');
const { requireRole } = require('../middleware/roleMiddleware');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');
const { formatDate } = require('../utils/formatDate');
const {
  adminListRules,
  createRules,
  idRules
} = require('../middleware/validators/designationValidator');

const router = express.Router();

router.use(ensureCsrfToken);
router.use(requireRole('admin', 'super_admin'));
router.use((req, res, next) => {
  res.locals.activeNav = 'designations';
  res.locals.formatDate = formatDate;
  next();
});

router.get('/', adminListRules, adminDesignationController.index);
router.get('/create', adminDesignationController.createPage);
router.post('/', verifyCsrf, createRules, adminDesignationController.create);
router.get('/:id/edit', idRules, adminDesignationController.editPage);
router.post('/:id/update', verifyCsrf, [...idRules, ...createRules], adminDesignationController.update);
router.post('/:id/delete', verifyCsrf, idRules, adminDesignationController.remove);
router.get('/:id', idRules, adminDesignationController.show);

module.exports = router;
