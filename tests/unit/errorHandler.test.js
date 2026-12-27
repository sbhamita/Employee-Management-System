const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const errorHandler = require('../../middleware/errorHandler');
const AppError = require('../../utils/AppError');
const { mockRes } = require('../helpers/stub');

describe('error handler', () => {
  it('returns JSON for API operational errors', () => {
    const res = mockRes();
    errorHandler(new AppError('Employee not found', 404), { originalUrl: '/api/v1/employees/9', headers: {} }, res, () => {});
    assert.equal(res.statusCode, 404);
    assert.equal(res.jsonBody.success, false);
    assert.equal(res.jsonBody.message, 'Employee not found');
  });

  it('maps a duplicate database error to HTTP 409', () => {
    const res = mockRes();
    const error = new Error('duplicate');
    error.code = 'ER_DUP_ENTRY';
    errorHandler(error, { originalUrl: '/api/v1/employees', headers: {} }, res, () => {});
    assert.equal(res.statusCode, 409);
    assert.equal(res.jsonBody.success, false);
  });

  it('renders the HTML error page for admin requests', () => {
    const res = mockRes();
    errorHandler(new AppError('Nope', 422), { originalUrl: '/admin/employees', headers: {} }, res, () => {});
    assert.equal(res.statusCode, 422);
    assert.equal(res.rendered.view, 'errors/500');
  });
});
