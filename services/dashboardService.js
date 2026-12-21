const AppError = require('../utils/AppError');
const Dashboard = require('../models/Dashboard');

const STATS_TTL_MS = 10000;
let statisticsCache = { expiresAt: 0, value: null };

const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Half Day', 'Leave'];
const RECENT_EMPLOYEES = 5;
const RECENT_LEAVES = 5;
const RECENT_ATTENDANCE = 8;

function isoToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function isRealDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function parseRange(from, to) {
  const today = isoToday();
  const start = from ? String(from).trim() : `${today.slice(0, 8)}01`;
  const end = to ? String(to).trim() : today;

  if (!isRealDate(start) || !isRealDate(end)) {
    throw new AppError('Use dates in YYYY-MM-DD format.', 422);
  }

  if (start > end) {
    throw new AppError('The start date must be on or before the end date.', 422);
  }

  const days = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;

  if (days > 366) {
    throw new AppError('Choose a date range of one year or less.', 422);
  }

  return { from: start, to: end };
}

function formatDisplayDate(iso) {
  if (!iso) {
    return '';
  }

  const [year, month, day] = iso.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(day)} ${names[Number(month) - 1]} ${year}`;
}

function series(rows, labelKey = 'label') {
  return {
    labels: rows.map((row) => row[labelKey]),
    values: rows.map((row) => row.total)
  };
}

function attendanceSeries(rows) {
  const totals = new Map(rows.map((row) => [row.label, row.total]));
  const values = ATTENDANCE_STATUSES.map((status) => totals.get(status) || 0);

  return {
    labels: ATTENDANCE_STATUSES,
    values,
    empty: values.every((value) => value === 0)
  };
}

async function joiningChart() {
  const currentMonth = await Dashboard.currentMonthStart();
  let rows = await Dashboard.joiningByMonth(currentMonth);

  if (rows.every((row) => row.total === 0)) {
    const latestMonth = await Dashboard.latestJoiningMonth();

    if (latestMonth && latestMonth !== currentMonth) {
      rows = await Dashboard.joiningByMonth(latestMonth);
    }
  }

  const chart = series(rows);

  return {
    ...chart,
    caption: rows.length ? `${rows[0].label} – ${rows[rows.length - 1].label}` : '',
    empty: chart.values.every((value) => value === 0)
  };
}

async function getStatistics() {
  if (statisticsCache.value && statisticsCache.expiresAt > Date.now()) {
    return statisticsCache.value;
  }

  const value = await Dashboard.statistics();
  statisticsCache = { expiresAt: Date.now() + STATS_TTL_MS, value };
  return value;
}

async function getEmployeeCharts() {
  const [departments, statuses, joining] = await Promise.all([
    Dashboard.employeesByDepartment(),
    Dashboard.employeesByStatus(),
    joiningChart()
  ]);
  const departmentChart = series(departments);
  const statusChart = series(statuses);

  return {
    departments: {
      ...departmentChart,
      empty: departmentChart.labels.length === 0
    },
    status: {
      ...statusChart,
      empty: statusChart.values.every((value) => value === 0)
    },
    joining
  };
}

async function getAttendanceChart(range) {
  const rows = await Dashboard.attendanceCounts(range.from, range.to);

  return {
    range,
    attendance: attendanceSeries(rows)
  };
}

function presentRecords(rows, dateFields) {
  return rows.map((row) => {
    const copy = { ...row };

    dateFields.forEach((field) => {
      copy[field] = formatDisplayDate(row[field]);
    });

    return copy;
  });
}

async function getDashboard(range) {
  const [statistics, charts, employees, leaves, attendanceRows, attendanceChart] = await Promise.all([
    getStatistics(),
    getEmployeeCharts(),
    Dashboard.recentEmployees(RECENT_EMPLOYEES),
    Dashboard.recentLeaves(RECENT_LEAVES),
    Dashboard.recentAttendance(RECENT_ATTENDANCE),
    getAttendanceChart(range)
  ]);

  return {
    statistics,
    charts: {
      ...charts,
      attendance: attendanceChart.attendance
    },
    recentEmployees: presentRecords(employees, ['joining_date']),
    recentLeaves: presentRecords(leaves, ['start_date', 'end_date']),
    recentAttendance: presentRecords(attendanceRows, ['attendance_date'])
  };
}

function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

module.exports = {
  parseRange,
  getStatistics,
  getEmployeeCharts,
  getAttendanceChart,
  getDashboard,
  safeJson
};
