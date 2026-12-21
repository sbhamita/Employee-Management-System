const { body, param, query } = require('express-validator');

const idParam = [
  param('id').isInt({ min: 1 }).withMessage('Id must be a positive integer').toInt()
];

function paginationRules(sortFields) {
  return [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer').toInt(),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100')
      .toInt(),
    query('search').optional().trim().isLength({ max: 100 }).withMessage('Search text must be 100 characters or fewer'),
    query('sort')
      .optional()
      .isIn(sortFields)
      .withMessage(`Sort must be one of: ${sortFields.join(', ')}`),
    query('sortBy')
      .optional()
      .isIn(sortFields)
      .withMessage(`sortBy must be one of: ${sortFields.join(', ')}`),
    query('order').optional().isIn(['asc', 'desc', 'ASC', 'DESC']).withMessage('Order must be asc or desc')
  ];
}

function dateRule(field, label, { optional = false } = {}) {
  let chain = body(field);

  if (optional) {
    chain = chain.optional({ nullable: true, checkFalsy: true });
  }

  return chain
    .trim()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage(`${label} must use YYYY-MM-DD`)
    .bail()
    .custom((value) => {
      const [year, month, day] = value.split('-').map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      const real =
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;

      if (!real) {
        throw new Error(`${label} is not a real calendar date`);
      }

      return true;
    });
}

function timeRule(field) {
  return body(field)
    .optional({ nullable: true, checkFalsy: true })
    .matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/)
    .withMessage(`${field} must use HH:MM or HH:MM:SS`);
}

module.exports = {
  idParam,
  paginationRules,
  dateRule,
  timeRule
};
