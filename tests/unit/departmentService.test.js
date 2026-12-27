const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear } = require('../helpers/stub');

function loadService(models) {
  clear([
    '../../services/departmentService',
    '../../models/Department',
    '../../models/Designation',
    '../../models/Employee',
    '../../utils/transaction'
  ]);
  stub('../../utils/transaction', { withTransaction: async (work) => work({}) });
  stub('../../models/Department', models.Department);
  stub('../../models/Designation', models.Designation);
  stub('../../models/Employee', models.Employee);
  return require('../../services/departmentService');
}

describe('department service', () => {
  let models;

  beforeEach(() => {
    models = {
      Department: {
        findById: async (id) => (Number(id) === 2 ? { id: 2, department_name: 'Engineering' } : null),
        findByName: async () => null,
        create: async () => 9,
        update: async () => {},
        remove: async () => {}
      },
      Designation: { countByDepartment: async () => 0, list: async () => [] },
      Employee: { countByDepartment: async () => 0, list: async () => ({ rows: [], total: 0 }) }
    };
  });

  it('returns a missing department as a 404', async () => {
    const service = loadService(models);
    await assert.rejects(() => service.getById(99), (error) => error.statusCode === 404);
  });

  it('rejects a duplicate department name', async () => {
    models.Department.findByName = async () => ({ id: 1, department_name: 'Engineering' });
    const service = loadService(models);
    await assert.rejects(
      () => service.create({ department_name: 'Engineering' }),
      (error) => error.statusCode === 409
    );
  });

  it('rejects an empty update', async () => {
    const service = loadService(models);
    await assert.rejects(() => service.update(2, {}), (error) => error.statusCode === 400);
  });

  it('refuses to delete a department that still has employees', async () => {
    models.Employee.countByDepartment = async () => 3;
    const service = loadService(models);
    await assert.rejects(() => service.remove(2), (error) => error.statusCode === 409);
  });
});
