const express = require('express');
const designationController = require('../controllers/designationController');
const validateRequest = require('../middleware/validateRequest');
const {
  listRules,
  createRules,
  updateRules,
  idRules
} = require('../middleware/validators/designationValidator');

const router = express.Router();

router.get('/', listRules, validateRequest, designationController.list);
router.get('/:id', idRules, validateRequest, designationController.getById);
router.post('/', createRules, validateRequest, designationController.create);
router.put('/:id', updateRules, validateRequest, designationController.update);
router.delete('/:id', idRules, validateRequest, designationController.remove);

module.exports = router;
