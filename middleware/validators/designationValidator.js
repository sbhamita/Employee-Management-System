const { body, query } = require('express-validator');
const { idParam, paginationRules } = require('./common');

function designationFields({ optional = false } = {}) {
  const name = body('designation_name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Designation name is required and must be 100 characters or fewer');
  const department = body('department_id')
    .isInt({ min: 1 })
    .withMessage('department_id must be a positive integer')
    .toInt();

  return [
    optional ? name.optional() : name,
    optional ? department.optional() : department,
    body('description')
      .optional({ nullable: true })
      .trim()
      .isLength({ max: 2000 })
      .withMessage('Description must be 2000 characters or fewer')
  ];
}

const listRules = [
  ...paginationRules(['id', 'name', 'department', 'created_at', 'employee_count']),
  query('department_id').optional().isInt({ min: 1 }).withMessage('department_id must be a positive integer').toInt(),
  query('search').optional().trim().isLength({ max: 100 }).withMessage('Search text must be 100 characters or fewer')
];

const adminListRules = [
  ...paginationRules(['id', 'name', 'department', 'created_at', 'employee_count']),
  query('department_id')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('department_id must be a positive integer')
    .toInt()
];

module.exports = {
  listRules,
  adminListRules,
  createRules: designationFields(),
  updateRules: [...idParam, ...designationFields({ optional: true })],
  idRules: idParam
};
