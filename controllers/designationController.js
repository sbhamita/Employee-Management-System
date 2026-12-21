const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const designationService = require('../services/designationService');

const list = asyncHandler(async (req, res) => {
  const result = await designationService.list(req.query);
  return success(res, {
    message: 'Designations retrieved successfully',
    data: result.rows,
    meta: result.meta
  });
});

const getById = asyncHandler(async (req, res) => {
  const designation = await designationService.getById(req.params.id);
  return success(res, {
    message: 'Designation retrieved successfully',
    data: designation
  });
});

const create = asyncHandler(async (req, res) => {
  const designation = await designationService.create(req.body);
  return success(res, {
    statusCode: 201,
    message: 'Designation created successfully',
    data: designation
  });
});

const update = asyncHandler(async (req, res) => {
  const designation = await designationService.update(req.params.id, req.body);
  return success(res, {
    message: 'Designation updated successfully',
    data: designation
  });
});

const remove = asyncHandler(async (req, res) => {
  await designationService.remove(req.params.id);
  return success(res, {
    message: 'Designation deleted successfully'
  });
});

module.exports = {
  list,
  getById,
  create,
  update,
  remove
};
