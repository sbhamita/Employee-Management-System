const { pool } = require('../config/database');

function asNumber(value) {
  return Number(value) || 0;
}

async function statistics() {
  const [rows] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM employees) AS totalEmployees,
       (SELECT COUNT(*) FROM employees WHERE employment_status = 'Active') AS activeEmployees,
       (SELECT COUNT(*) FROM employees WHERE employment_status = 'Inactive') AS inactiveEmployees,
       (SELECT COUNT(*) FROM departments) AS totalDepartments,
       (SELECT COUNT(*) FROM designations) AS totalDesignations,
       (SELECT COUNT(*) FROM leave_requests WHERE status = 'Pending') AS pendingLeaves,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = CURDATE() AND status = 'Present') AS presentToday,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = CURDATE() AND status = 'Absent') AS absentToday`
  );
  const row = rows[0];

  return {
    totalEmployees: asNumber(row.totalEmployees),
    activeEmployees: asNumber(row.activeEmployees),
    inactiveEmployees: asNumber(row.inactiveEmployees),
    totalDepartments: asNumber(row.totalDepartments),
    totalDesignations: asNumber(row.totalDesignations),
    pendingLeaves: asNumber(row.pendingLeaves),
    presentToday: asNumber(row.presentToday),
    absentToday: asNumber(row.absentToday)
  };
}

async function employeesByDepartment() {
  const [rows] = await pool.query(
    `SELECT d.department_name AS label, COUNT(e.id) AS total
     FROM departments AS d
     LEFT JOIN employees AS e ON e.department_id = d.id
     GROUP BY d.id, d.department_name
     ORDER BY d.department_name ASC`
  );

  return rows.map((row) => ({
    label: row.label,
    total: asNumber(row.total)
  }));
}

async function employeesByStatus() {
  const [rows] = await pool.query(
    `SELECT employment_status AS label, COUNT(*) AS total
     FROM employees
     GROUP BY employment_status
     ORDER BY employment_status ASC`
  );

  return rows.map((row) => ({
    label: row.label,
    total: asNumber(row.total)
  }));
}

async function currentMonthStart() {
  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(CURDATE(), '%Y-%m-01') AS monthStart`
  );

  return rows[0].monthStart;
}

async function latestJoiningMonth() {
  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(MAX(joining_date), '%Y-%m-01') AS monthStart FROM employees`
  );

  return rows[0].monthStart || null;
}

async function joiningByMonth(monthStart) {
  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(joining_date, '%Y-%m') AS monthKey, COUNT(*) AS total
     FROM employees
     WHERE joining_date >= DATE_SUB(?, INTERVAL 11 MONTH)
       AND joining_date < DATE_ADD(?, INTERVAL 1 MONTH)
     GROUP BY monthKey`,
    [monthStart, monthStart]
  );
  const totals = new Map(rows.map((row) => [row.monthKey, asNumber(row.total)]));
  const start = new Date(`${monthStart}T00:00:00Z`);
  const months = [];

  for (let step = 11; step >= 0; step -= 1) {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - step, 1));
    const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = date.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    months.push({
      label,
      total: totals.get(monthKey) || 0
    });
  }

  return months;
}

async function attendanceCounts(from, to) {
  const [rows] = await pool.query(
    `SELECT status AS label, COUNT(*) AS total
     FROM attendance
     WHERE attendance_date BETWEEN ? AND ?
     GROUP BY status`,
    [from, to]
  );

  return rows.map((row) => ({
    label: row.label,
    total: asNumber(row.total)
  }));
}

async function recentEmployees(limit) {
  const [rows] = await pool.query(
    `SELECT
       e.employee_code,
       e.first_name,
       e.last_name,
       d.department_name,
       g.designation_name,
       DATE_FORMAT(e.joining_date, '%Y-%m-%d') AS joining_date,
       e.employment_status
     FROM employees AS e
     INNER JOIN departments AS d ON d.id = e.department_id
     INNER JOIN designations AS g ON g.id = e.designation_id
     ORDER BY e.created_at DESC, e.id DESC
     LIMIT ?`,
    [limit]
  );

  return rows;
}

async function recentLeaves(limit) {
  const [rows] = await pool.query(
    `SELECT
       l.id,
       e.first_name,
       e.last_name,
       l.leave_type,
       DATE_FORMAT(l.start_date, '%Y-%m-%d') AS start_date,
       DATE_FORMAT(l.end_date, '%Y-%m-%d') AS end_date,
       l.status
     FROM leave_requests AS l
     INNER JOIN employees AS e ON e.id = l.employee_id
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT ?`,
    [limit]
  );

  return rows;
}

async function recentAttendance(limit) {
  const [rows] = await pool.query(
    `SELECT
       e.first_name,
       e.last_name,
       DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date,
       TIME_FORMAT(a.check_in, '%H:%i') AS check_in,
       TIME_FORMAT(a.check_out, '%H:%i') AS check_out,
       a.status
     FROM attendance AS a
     INNER JOIN employees AS e ON e.id = a.employee_id
     ORDER BY a.attendance_date DESC, a.id DESC
     LIMIT ?`,
    [limit]
  );

  return rows;
}

module.exports = {
  statistics,
  employeesByDepartment,
  employeesByStatus,
  currentMonthStart,
  latestJoiningMonth,
  joiningByMonth,
  attendanceCounts,
  recentEmployees,
  recentLeaves,
  recentAttendance
};
