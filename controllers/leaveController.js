const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const leaveService = require('../services/leaveService');

const list = asyncHandler(async (req, res) => {
  const result = await leaveService.list(req.query);
  return success(res, {
    message: 'Leave requests retrieved successfully',
    data: result.rows,
    meta: result.meta
  });
});

const getById = asyncHandler(async (req, res) => {
  const record = await leaveService.getById(req.params.id);
  return success(res, {
    message: 'Leave request retrieved successfully',
    data: record
  });
});

const create = asyncHandler(async (req, res) => {
  const record = await leaveService.create(req.body);
  return success(res, {
    statusCode: 201,
    message: 'Leave request created successfully',
    data: record
  });
});

const update = asyncHandler(async (req, res) => {
  const record = await leaveService.update(req.params.id, req.body);
  return success(res, {
    message: 'Leave request updated successfully',
    data: record
  });
});

const updateStatus = asyncHandler(async (req, res) => {
  const record = await leaveService.updateStatus(req.params.id, req.body.status);
  return success(res, {
    message: 'Leave status updated successfully',
    data: record
  });
});

const approve = asyncHandler(async (req, res) => {
  const record = await leaveService.review(req.params.id, 'Approved', {
    adminId: req.session && req.session.admin ? req.session.admin.id : null,
    remarks: req.body.admin_remarks || '',
    markAttendance: false
  });
  return success(res, {
    message: 'Leave request approved successfully',
    data: record
  });
});

const reject = asyncHandler(async (req, res) => {
  const record = await leaveService.review(req.params.id, 'Rejected', {
    adminId: req.session && req.session.admin ? req.session.admin.id : null,
    remarks: req.body.admin_remarks || req.body.reason || '',
    requireRemarks: true,
    markAttendance: false
  });
  return success(res, {
    message: 'Leave request rejected successfully',
    data: record
  });
});

const balances = asyncHandler(async (req, res) => {
  const leaveBalanceService = require('../services/leaveBalanceService');
  const result = await leaveBalanceService.list(req.query);
  return success(res, {
    message: 'Leave balances retrieved successfully',
    data: result
  });
});

const remove = asyncHandler(async (req, res) => {
  await leaveService.remove(req.params.id);
  return success(res, {
    message: 'Leave request deleted successfully'
  });
});

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
  approve,
  reject,
  balances,
  remove
};
