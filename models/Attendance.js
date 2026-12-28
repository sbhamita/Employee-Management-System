const { executor, likeParam } = require('../utils/sql');

const selectSql = `
  SELECT
    a.id,
    a.employee_id,
    e.employee_code,
    e.first_name,
    e.last_name,
    DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date,
    a.status,
    TIME_FORMAT(a.check_in, '%H:%i:%s') AS check_in,
    TIME_FORMAT(a.check_out, '%H:%i:%s') AS check_out,
    a.remarks,
    a.created_at,
    a.updated_at
  FROM attendance AS a
  INNER JOIN employees AS e ON e.id = a.employee_id
`;

function sortSql(sort, order) {
  if (sort === 'employee') {
    return `e.last_name ${order}, e.first_name ${order}, a.attendance_date DESC`;
  }

  return `a.attendance_date ${order}, a.id ${order}`;
}

async function list(filters, connection) {
  const where = [];
  const params = [];

  if (filters.employeeId) {
    where.push('a.employee_id = ?');
    params.push(filters.employeeId);
  }

  if (filters.attendanceDate) {
    where.push('a.attendance_date = ?');
    params.push(filters.attendanceDate);
  }

  if (filters.from) {
    where.push('a.attendance_date >= ?');
    params.push(filters.from);
  }

  if (filters.to) {
    where.push('a.attendance_date <= ?');
    params.push(filters.to);
  }

  if (filters.departmentId) {
    where.push('e.department_id = ?');
    params.push(filters.departmentId);
  }

  if (filters.status) {
    where.push('a.status = ?');
    params.push(filters.status);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const db = executor(connection);
  const [rows] = await db.query(
    `${selectSql} ${whereSql} ORDER BY ${sortSql(filters.sort, filters.order)} LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total
     FROM attendance AS a
     INNER JOIN employees AS e ON e.id = a.employee_id
     ${whereSql}`,
    params
  );

  return {
    rows,
    total: Number(countRows[0].total)
  };
}

async function findById(id, connection) {
  const [rows] = await executor(connection).query(`${selectSql} WHERE a.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

async function findByEmployeeAndDate(employeeId, attendanceDate, connection) {
  const [rows] = await executor(connection).query(
    `SELECT id, employee_id, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date
     FROM attendance
     WHERE employee_id = ? AND attendance_date = ?
     LIMIT 1`,
    [employeeId, attendanceDate]
  );

  return rows[0] || null;
}

async function countByEmployee(employeeId, connection) {
  const [rows] = await executor(connection).query(
    'SELECT COUNT(*) AS total FROM attendance WHERE employee_id = ?',
    [employeeId]
  );

  return Number(rows[0].total);
}

async function create(data, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO attendance (employee_id, attendance_date, status, check_in, check_out, remarks)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      data.employee_id,
      data.attendance_date,
      data.status,
      data.check_in,
      data.check_out,
      data.remarks || null
    ]
  );

  return result.insertId;
}

async function update(id, fields, connection) {
  const allowed = ['employee_id', 'attendance_date', 'status', 'check_in', 'check_out', 'remarks'];
  const entries = allowed
    .filter((key) => Object.prototype.hasOwnProperty.call(fields, key))
    .map((key) => [key, fields[key]]);

  if (entries.length === 0) {
    return false;
  }

  const assignments = entries.map(([key]) => `${key} = ?`).join(', ');
  const params = entries.map(([, value]) => value);
  params.push(id);
  const [result] = await executor(connection).query(
    `UPDATE attendance SET ${assignments} WHERE id = ?`,
    params
  );

  return result.affectedRows > 0;
}

async function remove(id, connection) {
  const [result] = await executor(connection).query('DELETE FROM attendance WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

const adminSelect = `
  SELECT
    a.id,
    a.employee_id,
    e.employee_code,
    e.first_name,
    e.last_name,
    e.employment_status,
    e.department_id,
    d.department_name,
    e.designation_id,
    g.designation_name,
    DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date,
    a.status,
    TIME_FORMAT(a.check_in, '%H:%i') AS check_in,
    TIME_FORMAT(a.check_out, '%H:%i') AS check_out,
    a.remarks,
    a.created_at,
    a.updated_at
  FROM attendance AS a
  INNER JOIN employees AS e ON e.id = a.employee_id
  INNER JOIN departments AS d ON d.id = e.department_id
  INNER JOIN designations AS g ON g.id = e.designation_id
`;

const adminFrom = `
  FROM attendance AS a
  INNER JOIN employees AS e ON e.id = a.employee_id
  INNER JOIN departments AS d ON d.id = e.department_id
  INNER JOIN designations AS g ON g.id = e.designation_id
`;

function adminSort(sort, order) {
  const direction = order === 'ASC' ? 'ASC' : 'DESC';
  const columns = {
    attendance_date: `a.attendance_date ${direction}, a.id ${direction}`,
    employee: `e.last_name ${direction}, e.first_name ${direction}, a.attendance_date ${direction}`,
    code: `e.employee_code ${direction}, a.attendance_date ${direction}`,
    department: `d.department_name ${direction}, e.last_name ${direction}, e.first_name ${direction}`,
    status: `a.status ${direction}, a.attendance_date ${direction}, a.id ${direction}`,
    check_in: `a.check_in ${direction}, a.id ${direction}`
  };

  return columns[sort] || columns.attendance_date;
}

function adminWhere(filters) {
  const where = [];
  const params = [];

  if (filters.search) {
    where.push(`(
      e.first_name LIKE ? ESCAPE '\\\\'
      OR e.last_name LIKE ? ESCAPE '\\\\'
      OR CONCAT(e.first_name, ' ', e.last_name) LIKE ? ESCAPE '\\\\'
      OR e.employee_code LIKE ? ESCAPE '\\\\'
    )`);
    const like = likeParam(filters.search);
    params.push(like, like, like, like);
  }

  if (filters.departmentId) {
    where.push('e.department_id = ?');
    params.push(filters.departmentId);
  }

  if (filters.employeeId) {
    where.push('a.employee_id = ?');
    params.push(filters.employeeId);
  }

  if (filters.status) {
    where.push('a.status = ?');
    params.push(filters.status);
  }

  if (filters.date) {
    where.push('a.attendance_date = ?');
    params.push(filters.date);
  } else {
    if (filters.from) {
      where.push('a.attendance_date >= ?');
      params.push(filters.from);
    }

    if (filters.to) {
      where.push('a.attendance_date <= ?');
      params.push(filters.to);
    }
  }

  return {
    whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params
  };
}

async function listAdmin(filters, connection) {
  const { whereSql, params } = adminWhere(filters);
  const db = executor(connection);
  const [rows] = await db.query(
    `${adminSelect} ${whereSql} ORDER BY ${adminSort(filters.sort, filters.order)} LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total ${adminFrom} ${whereSql}`,
    params
  );

  return {
    rows,
    total: Number(countRows[0].total)
  };
}

async function findAdminById(id, connection, { lock = false } = {}) {
  const db = executor(connection);

  if (lock) {
    const [locked] = await db.query('SELECT id FROM attendance WHERE id = ? FOR UPDATE', [id]);
    if (locked.length === 0) {
      return null;
    }
  }

  const [rows] = await db.query(`${adminSelect} WHERE a.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

async function summaryForDate(date, connection) {
  const [rows] = await executor(connection).query(
    `SELECT
       (SELECT COUNT(*) FROM employees) AS total_employees,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = ? AND status = 'Present') AS present_count,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = ? AND status = 'Absent') AS absent_count,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = ? AND status = 'Half Day') AS half_count,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = ? AND status = 'Leave') AS leave_count,
       (SELECT COUNT(*) FROM attendance
         WHERE attendance_date = ?
           AND status IN ('Present', 'Half Day')
           AND check_in > '09:30:00') AS late_count`,
    [date, date, date, date, date]
  );

  return rows[0];
}

async function rowsForDate(date, connection) {
  const [rows] = await executor(connection).query(
    `${adminSelect} WHERE a.attendance_date = ? ORDER BY e.last_name ASC, e.first_name ASC, a.id ASC`,
    [date]
  );

  return rows;
}

async function rosterForDate(date, connection) {
  const [rows] = await executor(connection).query(
    `SELECT
       e.id,
       e.employee_code,
       e.first_name,
       e.last_name,
       d.department_name,
       g.designation_name,
       a.id AS attendance_id,
       a.status,
       TIME_FORMAT(a.check_in, '%H:%i') AS check_in,
       TIME_FORMAT(a.check_out, '%H:%i') AS check_out,
       a.remarks
     FROM employees AS e
     INNER JOIN departments AS d ON d.id = e.department_id
     INNER JOIN designations AS g ON g.id = e.designation_id
     LEFT JOIN attendance AS a ON a.employee_id = e.id AND a.attendance_date = ?
     WHERE e.employment_status = 'Active'
     ORDER BY e.last_name ASC, e.first_name ASC, e.id ASC`,
    [date]
  );

  return rows;
}

async function employeeChoices(connection) {
  const [rows] = await executor(connection).query(
    `SELECT
       e.id,
       e.employee_code,
       e.first_name,
       e.last_name,
       e.employment_status,
       d.department_name
     FROM employees AS e
     INNER JOIN departments AS d ON d.id = e.department_id
     ORDER BY e.last_name ASC, e.first_name ASC, e.id ASC`
  );

  return rows;
}

async function rowsForEmployee(employeeId, from, to, connection) {
  const [rows] = await executor(connection).query(
    `${adminSelect}
     WHERE a.employee_id = ? AND a.attendance_date BETWEEN ? AND ?
     ORDER BY a.attendance_date ASC, a.id ASC`,
    [employeeId, from, to]
  );

  return rows;
}

async function aggregate({ from, to, departmentId }, connection) {
  const params = [from, to, from, to];
  let departmentSql = '';

  if (departmentId) {
    departmentSql = ' AND d.id = ?';
    params.push(departmentId);
  }

  const [rows] = await executor(connection).query(
    `SELECT
       e.id,
       e.employee_code,
       e.first_name,
       e.last_name,
       d.id AS department_id,
       d.department_name,
       COALESCE(SUM(a.status = 'Present'), 0) AS present_days,
       COALESCE(SUM(a.status = 'Absent'), 0) AS absent_days,
       COALESCE(SUM(a.status = 'Half Day'), 0) AS half_days,
       COALESCE(SUM(a.status = 'Leave'), 0) AS leave_days,
       COALESCE(SUM(a.status IN ('Present', 'Half Day') AND a.check_in > '09:30:00'), 0) AS late_days
     FROM employees AS e
     INNER JOIN departments AS d ON d.id = e.department_id
     LEFT JOIN attendance AS a
       ON a.employee_id = e.id
      AND a.attendance_date BETWEEN ? AND ?
     WHERE (
       e.employment_status = 'Active'
       OR EXISTS (
         SELECT 1 FROM attendance AS x
         WHERE x.employee_id = e.id AND x.attendance_date BETWEEN ? AND ?
       )
     )${departmentSql}
     GROUP BY e.id, e.employee_code, e.first_name, e.last_name, d.id, d.department_name
     ORDER BY d.department_name ASC, e.last_name ASC, e.first_name ASC`,
    params
  );

  return rows;
}

async function totalsForEmployee(employeeId, from, to, connection) {
  const [rows] = await executor(connection).query(
    `SELECT
       COALESCE(SUM(status = 'Present'), 0) AS present_days,
       COALESCE(SUM(status = 'Absent'), 0) AS absent_days,
       COALESCE(SUM(status = 'Half Day'), 0) AS half_days,
       COALESCE(SUM(status = 'Leave'), 0) AS leave_days,
       COALESCE(SUM(status IN ('Present', 'Half Day') AND check_in > '09:30:00'), 0) AS late_days
     FROM attendance
     WHERE employee_id = ? AND attendance_date BETWEEN ? AND ?`,
    [employeeId, from, to]
  );

  return {
    present: Number(rows[0].present_days),
    absent: Number(rows[0].absent_days),
    half: Number(rows[0].half_days),
    leave: Number(rows[0].leave_days),
    late: Number(rows[0].late_days)
  };
}

async function calendarCounts(from, to, employeeId, connection) {
  const params = [from, to];
  let employeeSql = '';

  if (employeeId) {
    employeeSql = ' AND a.employee_id = ?';
    params.push(employeeId);
  }

  const [rows] = await executor(connection).query(
    `SELECT
       DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date,
       a.status,
       COUNT(*) AS total
     FROM attendance AS a
     WHERE a.attendance_date BETWEEN ? AND ?${employeeSql}
     GROUP BY a.attendance_date, a.status
     ORDER BY a.attendance_date ASC`,
    params
  );

  return rows;
}

module.exports = {
  list,
  listAdmin,
  findById,
  findAdminById,
  findByEmployeeAndDate,
  countByEmployee,
  summaryForDate,
  rowsForDate,
  rosterForDate,
  employeeChoices,
  rowsForEmployee,
  totalsForEmployee,
  aggregate,
  calendarCounts,
  create,
  update,
  remove
};
