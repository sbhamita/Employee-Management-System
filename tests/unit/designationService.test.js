const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear } = require('../helpers/stub');

function loadService(models) {
  clear([
    '../../services/designationService',
    '../../models/Department',
    '../../models/Designation',
    '../../models/Employee',
    '../../utils/transaction'
  ]);
  stub('../../utils/transaction', { withTransaction: async (work) => work({}) });
  stub('../../models/Department', models.Department);
  stub('../../models/Designation', models.Designation);
  stub('../../models/Employee', models.Employee);
  return require('../../services/designationService');
}

describe('designation service', () => {
  let models;

  beforeEach(() => {
    models = {
      Department: {
        findById: async (id) => (Number(id) === 2 ? { id: 2, department_name: 'Engineering' } : null)
      },
      Designation: {
        findById: async (id) => (Number(id) === 4 ? { id: 4, department_id: 2, designation_name: 'Software Engineer' } : null),
        findByDepartmentAndName: async () => null,
        create: async () => 8,
        update: async () => {},
        remove: async () => {}
      },
      Employee: { countByDesignation: async () => 0, list: async () => ({ rows: [], total: 0 }) }
    };
  });

  it('rejects a designation for a missing department', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.create({ department_id: 99, designation_name: 'Analyst' }),
      (error) => error.statusCode === 422
    );
  });

  it('rejects a duplicate designation in the same department', async () => {
    models.Designation.findByDepartmentAndName = async () => ({ id: 4 });
    const service = loadService(models);
    await assert.rejects(
      () => service.create({ department_id: 2, designation_name: 'Software Engineer' }),
      (error) => error.statusCode === 409
    );
  });

  it('refuses to move a designation that still has employees', async () => {
    models.Employee.countByDesignation = async () => 2;
    const service = loadService(models);
    await assert.rejects(
      () => service.update(4, { department_id: 3 }),
      (error) => error.statusCode === 409
    );
  });

  it('refuses to delete a designation that still has employees', async () => {
    models.Employee.countByDesignation = async () => 1;
    const service = loadService(models);
    await assert.rejects(() => service.remove(4), (error) => error.statusCode === 409);
  });
});
