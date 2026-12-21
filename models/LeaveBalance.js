const { executor } = require('../utils/sql');

async function findAllocation(leaveType, year, connection) {
  const [rows] = await executor(connection).query(
    `SELECT leave_type, year, allocated_days
     FROM leave_allocations
     WHERE leave_type = ? AND year = ?
     LIMIT 1`,
    [leaveType, year]
  );

  return rows[0] || null;
}

async function latestAllocation(leaveType, year, connection) {
  const [rows] = await executor(connection).query(
    `SELECT leave_type, year, allocated_days
     FROM leave_allocations
     WHERE leave_type = ? AND year <= ?
     ORDER BY year DESC
     LIMIT 1`,
    [leaveType, year]
  );

  if (rows[0]) {
    return rows[0];
  }

  const [fallback] = await executor(connection).query(
    `SELECT leave_type, year, allocated_days
     FROM leave_allocations
     WHERE leave_type = ?
     ORDER BY year ASC
     LIMIT 1`,
    [leaveType]
  );

  return fallback[0] || null;
}

async function listAllocations(year, connection) {
  const [rows] = await executor(connection).query(
    `SELECT leave_type, year, allocated_days
     FROM leave_allocations
     WHERE year = ?
     ORDER BY leave_type`,
    [year]
  );

  return rows;
}

async function upsertAllocation(leaveType, year, allocatedDays, connection) {
  await executor(connection).query(
    `INSERT INTO leave_allocations (leave_type, year, allocated_days)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE allocated_days = VALUES(allocated_days)`,
    [leaveType, year, allocatedDays]
  );
}

async function findBalance(employeeId, leaveType, year, connection, { lock = false } = {}) {
  const sql = `SELECT id, employee_id, leave_type, year, allocated_days, used_days
     FROM leave_balances
     WHERE employee_id = ? AND leave_type = ? AND year = ?
     LIMIT 1${lock ? ' FOR UPDATE' : ''}`;
  const [rows] = await executor(connection).query(sql, [employeeId, leaveType, year]);
  return rows[0] || null;
}

async function insertBalance(row, connection) {
  await executor(connection).query(
    `INSERT INTO leave_balances (employee_id, leave_type, year, allocated_days, used_days)
     VALUES (?, ?, ?, ?, ?)`,
    [row.employee_id, row.leave_type, row.year, row.allocated_days, row.used_days || 0]
  );
}

async function setUsedDays(id, usedDays, connection) {
  await executor(connection).query(
    'UPDATE leave_balances SET used_days = ? WHERE id = ?',
    [usedDays, id]
  );
}

async function setAllocatedDays(leaveType, year, allocatedDays, connection) {
  await executor(connection).query(
    `UPDATE leave_balances
     SET allocated_days = ?
     WHERE leave_type = ? AND year = ?`,
    [allocatedDays, leaveType, year]
  );
}

async function maxUsed(leaveType, year, connection) {
  const [rows] = await executor(connection).query(
    `SELECT COALESCE(MAX(used_days), 0) AS used_days
     FROM leave_balances
     WHERE leave_type = ? AND year = ?`,
    [leaveType, year]
  );

  return Number(rows[0].used_days);
}

async function listBalances(filters, connection) {
  const where = ['b.year = ?'];
  const params = [filters.year];

  if (filters.employeeId) {
    where.push('b.employee_id = ?');
    params.push(filters.employeeId);
  }

  if (filters.leaveType) {
    where.push('b.leave_type = ?');
    params.push(filters.leaveType);
  }

  const [rows] = await executor(connection).query(
    `SELECT
       b.id,
       b.employee_id,
       e.employee_code,
       e.first_name,
       e.last_name,
       d.department_name,
       b.leave_type,
       b.year,
       b.allocated_days,
       b.used_days,
       (b.allocated_days - b.used_days) AS remaining_days
     FROM leave_balances AS b
     INNER JOIN employees AS e ON e.id = b.employee_id
     INNER JOIN departments AS d ON d.id = e.department_id
     WHERE ${where.join(' AND ')}
     ORDER BY e.last_name, e.first_name, b.leave_type`,
    params
  );

  return rows;
}

async function unpaidUsed(filters, connection) {
  const where = [
    "l.status = 'Approved'",
    "l.leave_type IN ('Unpaid Leave', 'Unpaid')",
    'YEAR(l.start_date) = ?'
  ];
  const params = [filters.year];

  if (filters.employeeId) {
    where.push('l.employee_id = ?');
    params.push(filters.employeeId);
  }

  const [rows] = await executor(connection).query(
    `SELECT
       l.employee_id,
       e.employee_code,
       e.first_name,
       e.last_name,
       d.department_name,
       COALESCE(SUM(l.total_days), 0) AS used_days
     FROM leave_requests AS l
     INNER JOIN employees AS e ON e.id = l.employee_id
     INNER JOIN departments AS d ON d.id = e.department_id
     WHERE ${where.join(' AND ')}
     GROUP BY l.employee_id, e.employee_code, e.first_name, e.last_name, d.department_name
     ORDER BY e.last_name, e.first_name`,
    params
  );

  return rows;
}

async function approvedDays(employeeId, bucket, year, connection) {
  const types = {
    'Casual Leave': ['Casual Leave'],
    'Sick Leave': ['Sick Leave', 'Sick'],
    'Earned Leave': ['Earned Leave', 'Annual']
  }[bucket] || [];

  if (!types.length) {
    return 0;
  }

  const placeholders = types.map(() => '?').join(', ');
  const [rows] = await executor(connection).query(
    `SELECT COALESCE(SUM(total_days), 0) AS used_days
     FROM leave_requests
     WHERE employee_id = ?
       AND status = 'Approved'
       AND YEAR(start_date) = ?
       AND leave_type IN (${placeholders})`,
    [employeeId, year, ...types]
  );

  return Number(rows[0].used_days);
}

async function activeEmployeeIds(connection) {
  const [rows] = await executor(connection).query(
    "SELECT id FROM employees WHERE employment_status = 'Active' ORDER BY id"
  );
  return rows.map((row) => row.id);
}

module.exports = {
  findAllocation,
  latestAllocation,
  listAllocations,
  upsertAllocation,
  findBalance,
  insertBalance,
  setUsedDays,
  setAllocatedDays,
  maxUsed,
  listBalances,
  unpaidUsed,
  approvedDays,
  activeEmployeeIds
};
