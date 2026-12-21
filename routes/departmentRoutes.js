const express = require('express');
const departmentController = require('../controllers/departmentController');
const validateRequest = require('../middleware/validateRequest');
const {
  listRules,
  createRules,
  updateRules,
  idRules
} = require('../middleware/validators/departmentValidator');

const router = express.Router();

router.get('/', listRules, validateRequest, departmentController.list);
router.get('/:id', idRules, validateRequest, departmentController.getById);
router.post('/', createRules, validateRequest, departmentController.create);
router.put('/:id', updateRules, validateRequest, departmentController.update);
router.delete('/:id', idRules, validateRequest, departmentController.remove);

module.exports = router;
