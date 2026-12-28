const {
  isRealDate,
  todayIso,
  parseMonth,
  monthBounds,
  shiftMonth,
  monthKey,
  monthGrid,
  WEEKDAYS
} = require('./attendance');

const ADMIN_TYPES = ['Casual Leave', 'Sick Leave', 'Earned Leave', 'Unpaid Leave', 'Other'];
const LEGACY_TYPES = ['Annual', 'Sick', 'Unpaid'];
const FILTER_TYPES = [...ADMIN_TYPES, ...LEGACY_TYPES];
const STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'];
const BALANCE_TYPES = ['Casual Leave', 'Sick Leave', 'Earned Leave'];

function balanceBucket(leaveType) {
  if (leaveType === 'Casual Leave') {
    return 'Casual Leave';
  }

  if (leaveType === 'Sick Leave' || leaveType === 'Sick') {
    return 'Sick Leave';
  }

  if (leaveType === 'Earned Leave' || leaveType === 'Annual') {
    return 'Earned Leave';
  }

  return null;
}

function isUnpaid(leaveType) {
  return leaveType === 'Unpaid Leave' || leaveType === 'Unpaid';
}

function leaveDays(startDate, endDate) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.round((end - start) / 86400000) + 1;
}

function eachDate(startDate, endDate) {
  const dates = [];
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const last = new Date(`${endDate}T00:00:00Z`);

  while (cursor <= last) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

function statusBadge(status) {
  if (status === 'Approved') {
    return 'text-bg-success';
  }

  if (status === 'Rejected') {
    return 'text-bg-danger';
  }

  if (status === 'Cancelled') {
    return 'text-bg-secondary';
  }

  return 'text-bg-warning';
}

function typeBadge(leaveType) {
  if (leaveType === 'Casual Leave') {
    return 'text-bg-primary';
  }

  if (leaveType === 'Sick Leave' || leaveType === 'Sick') {
    return 'text-bg-danger';
  }

  if (leaveType === 'Earned Leave' || leaveType === 'Annual') {
    return 'text-bg-success';
  }

  if (leaveType === 'Unpaid Leave' || leaveType === 'Unpaid') {
    return 'text-bg-secondary';
  }

  return 'text-bg-info';
}

function yearOf(date) {
  return Number(String(date).slice(0, 4));
}

module.exports = {
  ADMIN_TYPES,
  LEGACY_TYPES,
  FILTER_TYPES,
  STATUSES,
  BALANCE_TYPES,
  WEEKDAYS,
  balanceBucket,
  isUnpaid,
  leaveDays,
  eachDate,
  statusBadge,
  typeBadge,
  yearOf,
  isRealDate,
  todayIso,
  parseMonth,
  monthBounds,
  shiftMonth,
  monthKey,
  monthGrid
};
