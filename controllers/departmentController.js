const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const departmentService = require('../services/departmentService');

const list = asyncHandler(async (req, res) => {
  const result = await departmentService.list(req.query);
  return success(res, {
    message: 'Departments retrieved successfully',
    data: result.rows,
    meta: result.meta
  });
});

const getById = asyncHandler(async (req, res) => {
  const department = await departmentService.getById(req.params.id);
  return success(res, {
    message: 'Department retrieved successfully',
    data: department
  });
});

const create = asyncHandler(async (req, res) => {
  const department = await departmentService.create(req.body);
  return success(res, {
    statusCode: 201,
    message: 'Department created successfully',
    data: department
  });
});

const update = asyncHandler(async (req, res) => {
  const department = await departmentService.update(req.params.id, req.body);
  return success(res, {
    message: 'Department updated successfully',
    data: department
  });
});

const remove = asyncHandler(async (req, res) => {
  await departmentService.remove(req.params.id);
  return success(res, {
    message: 'Department deleted successfully'
  });
});

module.exports = {
  list,
  getById,
  create,
  update,
  remove
};
