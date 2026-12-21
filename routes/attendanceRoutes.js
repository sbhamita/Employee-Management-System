const express = require('express');
const attendanceController = require('../controllers/attendanceController');
const validateRequest = require('../middleware/validateRequest');
const {
  listRules,
  createRules,
  updateRules,
  idRules
} = require('../middleware/validators/attendanceValidator');

const router = express.Router();

router.get('/', listRules, validateRequest, attendanceController.list);
router.get('/:id', idRules, validateRequest, attendanceController.getById);
router.post('/', createRules, validateRequest, attendanceController.create);
router.put('/:id', updateRules, validateRequest, attendanceController.update);
router.delete('/:id', idRules, validateRequest, attendanceController.remove);

module.exports = router;
