const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear } = require('../helpers/stub');

function loadService(model) {
  clear([
    '../../services/leaveBalanceService',
    '../../models/LeaveBalance',
    '../../utils/transaction'
  ]);
  stub('../../utils/transaction', { withTransaction: async (work) => work({}) });
  stub('../../models/LeaveBalance', model);
  return require('../../services/leaveBalanceService');
}

describe('leave balance service', () => {
  it('rejects an approval that exceeds the remaining balance', async () => {
    const service = loadService({
      findBalance: async () => ({ id: 1, allocated_days: 12, used_days: 11 }),
      approvedDays: async () => 11,
      setUsedDays: async () => {},
      findAllocation: async () => ({ allocated_days: 12 }),
      latestAllocation: async () => ({ allocated_days: 12 })
    });

    await assert.rejects(
      () => service.assertCanApprove(1, 'Casual Leave', '2026-12-10', 2, {}),
      (error) => error.statusCode === 422
    );
  });

  it('allows unpaid leave without touching a deductible balance', async () => {
    const service = loadService({});
    const result = await service.assertCanApprove(1, 'Unpaid Leave', '2026-12-10', 3, {});
    assert.equal(result, null);
  });

  it('rejects an allocation lower than days already used', async () => {
    const service = loadService({
      activeEmployeeIds: async () => [],
      maxUsed: async () => 4
    });

    await assert.rejects(
      () => service.updateAllocation({ leave_type: 'Casual Leave', year: 2026, allocated_days: 2 }),
      (error) => error.statusCode === 422
    );
  });
});
