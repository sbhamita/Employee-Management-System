const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear } = require('../helpers/stub');

function loadService(models) {
  clear([
    '../../services/attendanceService',
    '../../models/Employee',
    '../../models/Attendance',
    '../../utils/transaction'
  ]);
  stub('../../utils/transaction', { withTransaction: async (work) => work({}) });
  stub('../../models/Employee', models.Employee);
  stub('../../models/Attendance', models.Attendance);
  return require('../../services/attendanceService');
}

describe('attendance service', () => {
  let models;

  beforeEach(() => {
    models = {
      Employee: {
        findById: async (id) => (Number(id) === 1 ? { id: 1, first_name: 'Priya', last_name: 'Sharma', employment_status: 'Active' } : null)
      },
      Attendance: {
        findById: async (id) => (Number(id) === 5 ? { id: 5, employee_id: 1, attendance_date: '2026-12-01', status: 'Present', check_in: '09:00:00', check_out: '18:00:00' } : null),
        findByEmployeeAndDate: async () => null,
        create: async () => 5,
        update: async () => {},
        remove: async () => {},
        findAdminById: async (id) => (Number(id) === 5 ? { id: 5, employee_id: 1, attendance_date: '2026-12-01', status: 'Present', check_in: '09:00:00', check_out: '18:00:00' } : null)
      }
    };
  });

  it('returns a missing attendance row as a 404', async () => {
    const service = loadService(models);
    await assert.rejects(() => service.getById(99), (error) => error.statusCode === 404);
  });

  it('rejects attendance for a missing employee', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.create({ employee_id: 99, attendance_date: '2026-12-02', status: 'Absent' }),
      (error) => error.statusCode === 422
    );
  });

  it('rejects a duplicate employee and date', async () => {
    models.Attendance.findByEmployeeAndDate = async () => ({ id: 5 });
    const service = loadService(models);
    await assert.rejects(
      () => service.create({ employee_id: 1, attendance_date: '2026-12-01', status: 'Present', check_in: '09:00' }),
      (error) => error.statusCode === 409
    );
  });

  it('rejects a partial update when the new check-out is earlier than the stored check-in', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.update(5, { check_out: '08:00' }),
      (error) => error.statusCode === 422
    );
  });

  it('rejects a check-out earlier than check-in on admin update', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.updateAdmin(5, { status: 'Present', check_in: '09:00', check_out: '08:00' }),
      (error) => error.statusCode === 422
    );
  });

  it('rejects bulk marking when no employee is selected', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.markDay('2026-12-01', []),
      (error) => error.statusCode === 422
    );
  });
});
