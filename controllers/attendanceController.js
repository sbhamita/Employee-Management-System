const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const attendanceService = require('../services/attendanceService');

const list = asyncHandler(async (req, res) => {
  const result = await attendanceService.list(req.query);
  return success(res, {
    message: 'Attendance records retrieved successfully',
    data: result.rows,
    meta: result.meta
  });
});

const getById = asyncHandler(async (req, res) => {
  const record = await attendanceService.getById(req.params.id);
  return success(res, {
    message: 'Attendance record retrieved successfully',
    data: record
  });
});

const create = asyncHandler(async (req, res) => {
  const record = await attendanceService.create(req.body);
  return success(res, {
    statusCode: 201,
    message: 'Attendance recorded successfully',
    data: record
  });
});

const update = asyncHandler(async (req, res) => {
  const record = await attendanceService.update(req.params.id, req.body);
  return success(res, {
    message: 'Attendance updated successfully',
    data: record
  });
});

const remove = asyncHandler(async (req, res) => {
  await attendanceService.remove(req.params.id);
  return success(res, {
    message: 'Attendance deleted successfully'
  });
});

module.exports = {
  list,
  getById,
  create,
  update,
  remove
};
