const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear, mockRes } = require('../helpers/stub');

function loadController(service) {
  clear([
    '../../controllers/adminEmployeeController',
    '../../services/employeeService',
    '../../services/departmentService',
    '../../services/designationService',
    '../../utils/generateEmployeeId',
    '../../utils/profileImage'
  ]);
  stub('../../services/employeeService', service);
  stub('../../services/departmentService', { list: async () => ({ rows: [] }) });
  stub('../../services/designationService', { list: async () => ({ rows: [] }) });
  stub('../../utils/generateEmployeeId', { peekNextEmployeeCode: async () => 'EMP010' });
  stub('../../utils/profileImage', { removeStored: () => {} });
  return require('../../controllers/adminEmployeeController');
}

describe('admin employee controller', () => {
  let req;
  let res;

  beforeEach(() => {
    req = {
      params: { id: '7' },
      query: {},
      body: {},
      session: {},
      fileError: '',
      storedProfileImage: undefined
    };
    res = mockRes();
    res.locals = {};
  });

  it('renders a 404 when the employee does not exist', async () => {
    const controller = loadController({
      getById: async () => {
        const error = new Error('Employee not found');
        error.statusCode = 404;
        throw error;
      }
    });

    await controller.show(req, res, (error) => {
      throw error;
    });

    assert.equal(res.statusCode, 404);
    assert.equal(res.rendered.view, 'errors/404');
  });

  it('redirects with success only after a delete succeeds', async () => {
    let removed = false;
    const controller = loadController({
      getById: async () => ({ id: 7, first_name: 'Priya', last_name: 'Sharma', profile_image: null }),
      remove: async () => {
        removed = true;
      }
    });
    req.session.save = (callback) => callback();

    await controller.remove(req, res, (error) => {
      throw error;
    });

    assert.equal(removed, true);
    assert.equal(req.session.flash.type, 'success');
    assert.equal(res.redirected, '/admin/employees');
  });

  it('does not report success when delete is blocked', async () => {
    const controller = loadController({
      getById: async () => ({ id: 7, first_name: 'Priya', last_name: 'Sharma', profile_image: null }),
      remove: async () => {
        const error = new Error('Cannot delete this employee while attendance exists');
        error.isOperational = true;
        error.statusCode = 409;
        throw error;
      }
    });
    req.session.save = (callback) => callback();

    await controller.remove(req, res, (error) => {
      throw error;
    });

    assert.equal(req.session.flash.type, 'error');
    assert.equal(res.redirected, '/admin/employees/7');
  });
});
