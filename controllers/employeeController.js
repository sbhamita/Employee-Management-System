const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const employeeService = require('../services/employeeService');

const list = asyncHandler(async (req, res) => {
  const result = await employeeService.list(req.query);
  return success(res, {
    message: 'Employees retrieved successfully',
    data: result.rows,
    meta: result.meta
  });
});

const getById = asyncHandler(async (req, res) => {
  const employee = await employeeService.getById(req.params.id);
  return success(res, {
    message: 'Employee retrieved successfully',
    data: employee
  });
});

const create = asyncHandler(async (req, res) => {
  const employee = await employeeService.create(req.body);
  return success(res, {
    statusCode: 201,
    message: 'Employee created successfully',
    data: employee
  });
});

const update = asyncHandler(async (req, res) => {
  const employee = await employeeService.update(req.params.id, req.body);
  return success(res, {
    message: 'Employee updated successfully',
    data: employee
  });
});

const remove = asyncHandler(async (req, res) => {
  await employeeService.remove(req.params.id);
  return success(res, {
    message: 'Employee deleted successfully'
  });
});

module.exports = {
  list,
  getById,
  create,
  update,
  remove
};
