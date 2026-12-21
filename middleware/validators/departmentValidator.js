const { body, query } = require('express-validator');
const { idParam, paginationRules } = require('./common');

function departmentFields({ optional = false } = {}) {
  const name = body('department_name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Department name is required and must be 100 characters or fewer');

  return [
    optional ? name.optional() : name,
    body('description')
      .optional({ nullable: true })
      .trim()
      .isLength({ max: 2000 })
      .withMessage('Description must be 2000 characters or fewer'),
    body('status').optional().isIn(['Active', 'Inactive']).withMessage('Status must be Active or Inactive')
  ];
}

const listRules = [
  ...paginationRules(['id', 'name', 'created_at', 'employee_count', 'designation_count']),
  query('search').optional().trim().isLength({ max: 100 }).withMessage('Search text must be 100 characters or fewer'),
  query('status').optional({ values: 'falsy' }).isIn(['Active', 'Inactive']).withMessage('Status must be Active or Inactive')
];

const adminListRules = [
  ...paginationRules(['id', 'name', 'created_at', 'employee_count', 'designation_count']),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['Active', 'Inactive'])
    .withMessage('Status must be Active or Inactive')
];

module.exports = {
  listRules,
  adminListRules,
  createRules: departmentFields(),
  updateRules: [...idParam, ...departmentFields({ optional: true })],
  idRules: idParam
};
