const { body, query } = require('express-validator');
const { idParam, paginationRules, dateRule, timeRule } = require('./common');

const statuses = ['Present', 'Absent', 'Half Day', 'Leave'];

function attendanceFields({ optional = false } = {}) {
  const employee = body('employee_id')
    .isInt({ min: 1 })
    .withMessage('employee_id must be a positive integer')
    .toInt();
  const status = body('status').isIn(statuses).withMessage('Status must be Present, Absent, Half Day, or Leave');

  return [
    optional ? employee.optional() : employee,
    dateRule('attendance_date', 'Attendance date', { optional }),
    optional ? status.optional() : status,
    timeRule('check_in'),
    timeRule('check_out'),
    body('remarks')
      .optional({ nullable: true })
      .trim()
      .isLength({ max: 500 })
      .withMessage('Remarks must be 500 characters or fewer'),
    body('check_in').custom((value, { req }) => {
      const statusValue = req.body.status;
      const needsCheckIn = statusValue === 'Present' || statusValue === 'Half Day';
      if (!optional && needsCheckIn && !value) {
        throw new Error('check_in is required when status is Present or Half Day');
      }
      return true;
    }),
    body('check_out').custom((value, { req }) => {
      if (!value || !req.body.check_in) {
        return true;
      }

      const start = req.body.check_in.length === 5 ? `${req.body.check_in}:00` : req.body.check_in;
      const end = value.length === 5 ? `${value}:00` : value;

      if (end < start) {
        throw new Error('check_out cannot be earlier than check_in');
      }

      return true;
    })
  ];
}

const listRules = [
  ...paginationRules(['attendance_date', 'employee']),
  query('employee_id').optional().isInt({ min: 1 }).withMessage('employee_id must be a positive integer').toInt(),
  query('attendance_date')
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('attendance_date must use YYYY-MM-DD'),
  query('status').optional().isIn(statuses).withMessage('Status must be Present, Absent, Half Day, or Leave'),
  query('department_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('department_id must be a positive integer').toInt(),
  query('from').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('from must use YYYY-MM-DD'),
  query('to').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('to must use YYYY-MM-DD'),
  query('start_date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('start_date must use YYYY-MM-DD'),
  query('end_date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('end_date must use YYYY-MM-DD')
];

const adminListRules = [
  ...paginationRules(['attendance_date', 'employee', 'code', 'department', 'status', 'check_in']),
  query('department_id')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('department_id must be a positive integer')
    .toInt(),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(statuses)
    .withMessage('Status must be Present, Absent, Half Day, or Leave'),
  query('date')
    .optional({ values: 'falsy' })
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('Date must use YYYY-MM-DD'),
  query('from')
    .optional({ values: 'falsy' })
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('The start date must use YYYY-MM-DD'),
  query('to')
    .optional({ values: 'falsy' })
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('The end date must use YYYY-MM-DD')
];

const adminUpdateRules = [
  ...idParam,
  body('status').isIn(statuses).withMessage('Status must be Present, Absent, Half Day, or Leave'),
  timeRule('check_in'),
  timeRule('check_out'),
  body('remarks')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Remarks must be 500 characters or fewer'),
  body('check_in').custom((value, { req }) => {
    const needsCheckIn = req.body.status === 'Present' || req.body.status === 'Half Day';
    if (needsCheckIn && !value) {
      throw new Error('Check-in is required when the status is Present or Half Day');
    }
    return true;
  }),
  body('check_out').custom((value, { req }) => {
    if (!value || !req.body.check_in) {
      return true;
    }

    const start = req.body.check_in.length === 5 ? `${req.body.check_in}:00` : req.body.check_in;
    const end = value.length === 5 ? `${value}:00` : value;

    if (end < start) {
      throw new Error('Check-out cannot be earlier than check-in');
    }

    return true;
  })
];

module.exports = {
  listRules,
  adminListRules,
  createRules: attendanceFields(),
  updateRules: [...idParam, ...attendanceFields({ optional: true })],
  adminUpdateRules,
  idRules: idParam
};
