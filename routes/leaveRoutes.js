const express = require('express');
const leaveController = require('../controllers/leaveController');
const validateRequest = require('../middleware/validateRequest');
const {
  listRules,
  createRules,
  updateRules,
  statusRules,
  idRules
} = require('../middleware/validators/leaveValidator');

const router = express.Router();

router.get('/', listRules, validateRequest, leaveController.list);
router.get('/balances', leaveController.balances);
router.patch('/:id/status', statusRules, validateRequest, leaveController.updateStatus);
router.patch('/:id/approve', idRules, validateRequest, leaveController.approve);
router.patch('/:id/reject', idRules, validateRequest, leaveController.reject);
router.get('/:id', idRules, validateRequest, leaveController.getById);
router.post('/', createRules, validateRequest, leaveController.create);
router.put('/:id', updateRules, validateRequest, leaveController.update);
router.delete('/:id', idRules, validateRequest, leaveController.remove);

module.exports = router;
