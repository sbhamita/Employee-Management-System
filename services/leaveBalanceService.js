const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const LeaveBalance = require('../models/LeaveBalance');
const { BALANCE_TYPES, balanceBucket, yearOf } = require('../utils/leave');

async function allocationFor(leaveType, year, connection) {
  const exact = await LeaveBalance.findAllocation(leaveType, year, connection);

  if (exact) {
    return Number(exact.allocated_days);
  }

  const fallback = await LeaveBalance.latestAllocation(leaveType, year, connection);

  if (!fallback) {
    throw new AppError(`No leave allocation is stored for ${leaveType}.`, 422);
  }

  await LeaveBalance.upsertAllocation(leaveType, year, fallback.allocated_days, connection);
  return Number(fallback.allocated_days);
}

async function ensureBalance(employeeId, bucket, year, connection) {
  const existing = await LeaveBalance.findBalance(employeeId, bucket, year, connection, { lock: true });

  if (existing) {
    return existing;
  }

  const allocated = await allocationFor(bucket, year, connection);
  await LeaveBalance.insertBalance({
    employee_id: employeeId,
    leave_type: bucket,
    year,
    allocated_days: allocated,
    used_days: 0
  }, connection);

  return LeaveBalance.findBalance(employeeId, bucket, year, connection, { lock: true });
}

async function refreshUsed(employeeId, bucket, year, connection) {
  const balance = await ensureBalance(employeeId, bucket, year, connection);
  const used = await LeaveBalance.approvedDays(employeeId, bucket, year, connection);
  await LeaveBalance.setUsedDays(balance.id, used, connection);
  return {
    ...balance,
    used_days: used,
    remaining_days: Number(balance.allocated_days) - used
  };
}

async function assertCanApprove(employeeId, leaveType, startDate, days, connection) {
  const bucket = balanceBucket(leaveType);

  if (!bucket) {
    return null;
  }

  const year = yearOf(startDate);
  const balance = await refreshUsed(employeeId, bucket, year, connection);
  const remaining = Number(balance.allocated_days) - Number(balance.used_days);

  if (days > remaining) {
    throw new AppError(
      `${bucket} balance is ${remaining} day(s). This request needs ${days} day(s).`,
      422
    );
  }

  return balance;
}

async function syncEmployeeYear(employeeId, leaveType, startDate, connection) {
  const bucket = balanceBucket(leaveType);

  if (!bucket) {
    return;
  }

  await refreshUsed(employeeId, bucket, yearOf(startDate), connection);
}

async function prepareYear(year, connection) {
  const employeeIds = await LeaveBalance.activeEmployeeIds(connection);

  for (const employeeId of employeeIds) {
    for (const bucket of BALANCE_TYPES) {
      await refreshUsed(employeeId, bucket, year, connection);
    }
  }
}

async function list(query) {
  const year = Number(query.year) || new Date().getFullYear();
  const employeeId = query.employee_id ? Number(query.employee_id) : undefined;
  const leaveType = query.leave_type || '';

  return withTransaction(async (connection) => {
    await prepareYear(year, connection);

    const balances = leaveType && leaveType !== 'Unpaid Leave'
      ? await LeaveBalance.listBalances({ year, employeeId, leaveType }, connection)
      : leaveType === 'Unpaid Leave'
        ? []
        : await LeaveBalance.listBalances({ year, employeeId }, connection);

    const unpaid = !leaveType || leaveType === 'Unpaid Leave'
      ? await LeaveBalance.unpaidUsed({ year, employeeId }, connection)
      : [];

    const allocations = [];
    for (const bucket of BALANCE_TYPES) {
      allocations.push({
        leave_type: bucket,
        year,
        allocated_days: await allocationFor(bucket, year, connection)
      });
    }

    return {
      year,
      balances: balances.map((row) => ({
        ...row,
        allocated_days: Number(row.allocated_days),
        used_days: Number(row.used_days),
        remaining_days: Number(row.remaining_days)
      })),
      unpaid: unpaid.map((row) => ({
        ...row,
        used_days: Number(row.used_days)
      })),
      allocations
    };
  });
}

async function updateAllocation(input) {
  const year = Number(input.year);
  const leaveType = input.leave_type;
  const allocated = Number(input.allocated_days);

  if (!BALANCE_TYPES.includes(leaveType)) {
    throw new AppError('Allocation can be set for Casual Leave, Sick Leave, or Earned Leave.', 422);
  }

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new AppError('Year must be between 2000 and 2100.', 422);
  }

  if (!Number.isFinite(allocated) || allocated < 0 || allocated > 366) {
    throw new AppError('Allocated days must be between 0 and 366.', 422);
  }

  return withTransaction(async (connection) => {
    await prepareYear(year, connection);
    const used = await LeaveBalance.maxUsed(leaveType, year, connection);

    if (allocated < used) {
      throw new AppError(
        `${leaveType} already has ${used} used day(s) in ${year}. Allocation cannot be lower than that.`,
        422
      );
    }

    await LeaveBalance.upsertAllocation(leaveType, year, allocated, connection);
    await LeaveBalance.setAllocatedDays(leaveType, year, allocated, connection);
    return { leave_type: leaveType, year, allocated_days: allocated };
  });
}

module.exports = {
  assertCanApprove,
  syncEmployeeYear,
  list,
  updateAllocation,
  refreshUsed
};
