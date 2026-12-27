const { body, query } = require('express-validator');
const { idParam, paginationRules, dateRule } = require('./common');

const statuses = ['Pending', 'Approved', 'Rejected'];

function leaveFields({ optional = false } = {}) {
  const employee = body('employee_id')
    .isInt({ min: 1 })
    .withMessage('employee_id must be a positive integer')
    .toInt();
  const leaveType = body('leave_type')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Leave type is required and must be 50 characters or fewer');
  const reason = body('reason')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Reason is required and must be 500 characters or fewer');

  return [
    optional ? employee.optional() : employee,
    optional ? leaveType.optional() : leaveType,
    dateRule('start_date', 'Start date', { optional }),
    dateRule('end_date', 'End date', { optional }).custom((value, { req }) => {
      if (value && req.body.start_date && value < req.body.start_date) {
        throw new Error('end_date cannot be before start_date');
      }
      return true;
    }),
    optional ? reason.optional() : reason,
    body('status').optional().isIn(statuses).withMessage('Status must be Pending, Approved, or Rejected')
  ];
}

const listRules = [
  ...paginationRules(['start_date', 'employee']),
  query('employee_id').optional().isInt({ min: 1 }).withMessage('employee_id must be a positive integer').toInt(),
  query('leave_type').optional().trim().isLength({ min: 1, max: 50 }).withMessage('Leave type must be 50 characters or fewer'),
  query('status').optional().isIn(statuses).withMessage('Status must be Pending, Approved, or Rejected'),
  query('from').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('from must use YYYY-MM-DD'),
  query('to').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('to must use YYYY-MM-DD'),
  query('start_date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('start_date must use YYYY-MM-DD'),
  query('end_date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('end_date must use YYYY-MM-DD')
];

const statusRules = [
  ...idParam,
  body('status').isIn(['Approved', 'Rejected']).withMessage('Status must be Approved or Rejected')
];

const adminTypes = ['Casual Leave', 'Sick Leave', 'Earned Leave', 'Unpaid Leave', 'Other'];
const filterTypes = [...adminTypes, 'Annual', 'Sick', 'Unpaid'];

const adminCreateRules = [
  body('employee_id').isInt({ min: 1 }).withMessage('Choose an employee.').toInt(),
  body('leave_type').isIn(adminTypes).withMessage('Choose a leave type from the list.'),
  dateRule('start_date', 'Start date'),
  dateRule('end_date', 'End date').custom((value, { req }) => {
    if (value && req.body.start_date && value < req.body.start_date) {
      throw new Error('End date cannot be before the start date.');
    }
    return true;
  }),
  body('reason').trim().isLength({ min: 1, max: 500 }).withMessage('Reason is required and must be 500 characters or fewer.')
];

const adminUpdateRules = [
  ...idParam,
  ...adminCreateRules
];

const adminListRules = [
  ...paginationRules(['start_date', 'employee', 'status', 'leave_type', 'created_at']),
  query('search').optional().trim().isLength({ max: 100 }).withMessage('Search text must be 100 characters or fewer'),
  query('department_id').optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage('Department must be a positive integer').toInt(),
  query('leave_type').optional({ checkFalsy: true }).isIn(filterTypes).withMessage('Choose a leave type from the list.'),
  query('status').optional({ checkFalsy: true }).isIn(statuses).withMessage('Status must be Pending, Approved, or Rejected'),
  query('from').optional({ checkFalsy: true }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('From date must use YYYY-MM-DD'),
  query('to').optional({ checkFalsy: true }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('To date must use YYYY-MM-DD')
];

const approveRules = [
  ...idParam,
  body('admin_remarks').optional({ checkFalsy: true }).trim().isLength({ max: 500 }).withMessage('Remarks must be 500 characters or fewer.')
];

const rejectRules = [
  ...idParam,
  body('admin_remarks').trim().isLength({ min: 1, max: 500 }).withMessage('A rejection reason is required and must be 500 characters or fewer.')
];

module.exports = {
  listRules,
  createRules: leaveFields(),
  updateRules: [...idParam, ...leaveFields({ optional: true })],
  statusRules,
  idRules: idParam,
  adminCreateRules,
  adminUpdateRules,
  adminListRules,
  approveRules,
  rejectRules
};
