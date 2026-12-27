const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

function stub(modulePath, exports) {
  const resolved = require.resolve(modulePath);
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports
  };
}

function loadService(models) {
  [
    '../../services/employeeService',
    '../../models/Employee',
    '../../models/Department',
    '../../models/Designation',
    '../../models/Attendance',
    '../../models/Leave',
    '../../utils/transaction',
    '../../utils/generateEmployeeId'
  ].forEach((modulePath) => {
    delete require.cache[require.resolve(modulePath)];
  });

  stub('../../utils/transaction', {
    withTransaction: async (work) => work({})
  });
  stub('../../utils/generateEmployeeId', {
    generateEmployeeCode: async () => 'EMP099'
  });
  stub('../../models/Department', models.Department);
  stub('../../models/Designation', models.Designation);
  stub('../../models/Employee', models.Employee);
  stub('../../models/Attendance', models.Attendance || { countByEmployee: async () => 0 });
  stub('../../models/Leave', models.Leave || { countByEmployee: async () => 0 });

  return require('../../services/employeeService');
}

describe('employee service', () => {
  let models;

  beforeEach(() => {
    models = {
      Department: {
        findById: async () => ({ id: 2, department_name: 'Engineering' })
      },
      Designation: {
        findById: async () => ({ id: 4, department_id: 2, designation_name: 'Software Engineer' })
      },
      Employee: {
        findByEmail: async () => null,
        findById: async (id) => (Number(id) === 7 ? { id: 7, email: 'asha@ems.local', department_id: 2, designation_id: 4 } : null),
        create: async () => 7,
        update: async () => {},
        remove: async () => {}
      }
    };
  });

  it('returns a missing employee as a 404', async () => {
    const service = loadService(models);
    await assert.rejects(() => service.getById(99), (error) => error.statusCode === 404);
  });

  it('rejects a duplicate email before insert', async () => {
    models.Employee.findByEmail = async () => ({ id: 3, email: 'asha@ems.local' });
    const service = loadService(models);

    await assert.rejects(
      () => service.create({
        first_name: 'Asha',
        last_name: 'Nair',
        email: 'asha@ems.local',
        department_id: 2,
        designation_id: 4
      }),
      (error) => error.statusCode === 409
    );
  });

  it('rejects an empty update', async () => {
    const service = loadService(models);
    await assert.rejects(() => service.update(7, {}), (error) => error.statusCode === 400);
  });

  it('refuses to delete an employee who still has attendance', async () => {
    const service = loadService({
      ...models,
      Attendance: { countByEmployee: async () => 2 },
      Leave: { countByEmployee: async () => 0 }
    });

    await assert.rejects(() => service.remove(7), (error) => error.statusCode === 409);
  });
});
