const { body, query } = require('express-validator');
const { idParam, paginationRules, dateRule } = require('./common');

const genders = ['Male', 'Female', 'Other'];
const statuses = ['Active', 'Inactive'];

function personFields({ optional = false } = {}) {
  const required = (chain) => (optional ? chain.optional() : chain);

  return [
    required(body('first_name'))
      .trim()
      .isLength({ min: 1, max: 80 })
      .withMessage('First name is required and must be 80 characters or fewer'),
    required(body('last_name'))
      .trim()
      .isLength({ min: 1, max: 80 })
      .withMessage('Last name is required and must be 80 characters or fewer'),
    required(body('email'))
      .trim()
      .isEmail()
      .withMessage('A valid email address is required')
      .isLength({ max: 255 })
      .withMessage('Email must be 255 characters or fewer')
      .bail()
      .customSanitizer((value) => value.toLowerCase()),
    required(body('phone'))
      .trim()
      .matches(/^[0-9+\-() ]{7,20}$/)
      .withMessage('Phone must be 7 to 20 characters and contain only digits, spaces, +, -, or parentheses')
      .bail()
      .custom((value) => {
        const digits = value.replace(/\D/g, '');
        if (digits.length < 7 || digits.length > 15) {
          throw new Error('Phone must contain 7 to 15 digits');
        }
        return true;
      }),
    required(body('gender')).isIn(genders).withMessage('Gender must be Male, Female, or Other'),
    dateRule('date_of_birth', 'Date of birth', { optional }).custom((value, { req }) => {
      if (value === undefined) {
        return true;
      }

      const now = new Date();
      const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
      ].join('-');

      if (value > today) {
        throw new Error('Date of birth cannot be in the future');
      }

      return true;
    }),
    required(body('address'))
      .trim()
      .isLength({ min: 1, max: 255 })
      .withMessage('Address is required and must be 255 characters or fewer'),
    required(body('department_id'))
      .isInt({ min: 1 })
      .withMessage('department_id must be a positive integer')
      .toInt(),
    required(body('designation_id'))
      .isInt({ min: 1 })
      .withMessage('designation_id must be a positive integer')
      .toInt(),
    dateRule('joining_date', 'Joining date', { optional }),
    required(body('salary'))
      .isFloat({ min: 0, max: 99999999.99 })
      .withMessage('Salary must be a number from 0 to 99999999.99')
      .toFloat(),
    body('employment_status')
      .optional()
      .isIn(statuses)
      .withMessage('Employment status must be Active or Inactive')
  ];
}

const listRules = [
  ...paginationRules(['joining_date', 'name', 'id']),
  query('department_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('department_id must be a positive integer').toInt(),
  query('designation_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('designation_id must be a positive integer').toInt(),
  query('status')
    .optional({ values: 'falsy' })
    .customSanitizer((value) => {
      const text = String(value);
      return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
    })
    .isIn(statuses)
    .withMessage('Status must be Active or Inactive')
];

const createRules = personFields();
const updateRules = [...idParam, ...personFields({ optional: true })];

module.exports = {
  listRules,
  createRules,
  updateRules,
  idRules: idParam
};
