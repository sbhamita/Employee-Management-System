const express = require('express');
const employeeController = require('../controllers/employeeController');
const validateRequest = require('../middleware/validateRequest');
const {
  listRules,
  createRules,
  updateRules,
  idRules
} = require('../middleware/validators/employeeValidator');

const router = express.Router();

router.get('/', listRules, validateRequest, employeeController.list);
router.get('/:id', idRules, validateRequest, employeeController.getById);
router.post('/', createRules, validateRequest, employeeController.create);
router.put('/:id', updateRules, validateRequest, employeeController.update);
router.delete('/:id', idRules, validateRequest, employeeController.remove);

module.exports = router;
