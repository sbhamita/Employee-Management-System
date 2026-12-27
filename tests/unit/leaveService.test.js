const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear } = require('../helpers/stub');

function loadService(models) {
  clear([
    '../../services/leaveService',
    '../../services/leaveBalanceService',
    '../../models/Employee',
    '../../models/Leave',
    '../../models/Attendance',
    '../../utils/transaction'
  ]);
  stub('../../utils/transaction', { withTransaction: async (work) => work({}) });
  stub('../../models/Employee', models.Employee);
  stub('../../models/Leave', models.Leave);
  stub('../../models/Attendance', models.Attendance);
  stub('../../services/leaveBalanceService', models.leaveBalanceService);
  return require('../../services/leaveService');
}

describe('leave service', () => {
  let models;

  beforeEach(() => {
    models = {
      Employee: {
        findById: async (id) => (Number(id) === 1 ? { id: 1, employment_status: 'Active' } : null)
      },
      Leave: {
        findById: async (id) => (Number(id) === 11 ? {
          id: 11,
          employee_id: 1,
          leave_type: 'Casual Leave',
          start_date: '2026-12-10',
          end_date: '2026-12-11',
          total_days: 2,
          status: 'Pending'
        } : null),
        findOverlap: async () => null,
        create: async () => 11,
        update: async () => {},
        remove: async () => {}
      },
      Attendance: {
        findByEmployeeAndDate: async () => null,
        create: async () => 1
      },
      leaveBalanceService: {
        assertCanApprove: async () => {},
        syncEmployeeYear: async () => {}
      }
    };
  });

  it('rejects an inverted date range', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.create({
        employee_id: 1,
        leave_type: 'Casual Leave',
        start_date: '2026-12-12',
        end_date: '2026-12-10',
        reason: 'Trip'
      }),
      (error) => error.statusCode === 422
    );
  });

  it('rejects overlapping pending or approved leave', async () => {
    models.Leave.findOverlap = async () => ({ status: 'Pending', start_date: '2026-12-10', end_date: '2026-12-11' });
    const service = loadService(models);
    await assert.rejects(
      () => service.create({
        employee_id: 1,
        leave_type: 'Casual Leave',
        start_date: '2026-12-10',
        end_date: '2026-12-11',
        reason: 'Trip'
      }),
      (error) => error.statusCode === 409
    );
  });

  it('does not change balances when a pending request is created', async () => {
    let synced = false;
    models.leaveBalanceService.syncEmployeeYear = async () => {
      synced = true;
    };
    const service = loadService(models);
    const record = await service.create({
      employee_id: 1,
      leave_type: 'Casual Leave',
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      reason: 'Trip'
    });
    assert.equal(record.status, 'Pending');
    assert.equal(synced, false);
  });

  it('syncs the balance only after a successful approval', async () => {
    let synced = false;
    let status = 'Pending';
    models.Leave.findById = async () => ({
      id: 11,
      employee_id: 1,
      leave_type: 'Casual Leave',
      start_date: '2026-12-10',
      end_date: '2026-12-11',
      total_days: 2,
      status
    });
    models.Leave.update = async (id, fields) => {
      status = fields.status || status;
    };
    models.leaveBalanceService.syncEmployeeYear = async () => {
      synced = true;
    };
    const service = loadService(models);
    const record = await service.review(11, 'Approved', { adminId: 1, remarks: 'OK' });
    assert.equal(record.status, 'Approved');
    assert.equal(synced, true);
  });

  it('requires a rejection reason when the admin form asks for one', async () => {
    const service = loadService(models);
    await assert.rejects(
      () => service.review(11, 'Rejected', { requireRemarks: true, remarks: '' }),
      (error) => error.statusCode === 422
    );
  });
});
