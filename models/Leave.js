const { executor, likeParam } = require('../utils/sql');

const selectSql = `
  SELECT
    l.id,
    l.employee_id,
    e.employee_code,
    e.first_name,
    e.last_name,
    e.department_id,
    d.department_name,
    g.designation_name,
    l.leave_type,
    DATE_FORMAT(l.start_date, '%Y-%m-%d') AS start_date,
    DATE_FORMAT(l.end_date, '%Y-%m-%d') AS end_date,
    l.total_days,
    l.reason,
    l.admin_remarks,
    l.status,
    l.reviewed_by,
    a.name AS reviewer_name,
    l.reviewed_at,
    l.document_path,
    l.created_at,
    l.updated_at
  FROM leave_requests AS l
  INNER JOIN employees AS e ON e.id = l.employee_id
  INNER JOIN departments AS d ON d.id = e.department_id
  INNER JOIN designations AS g ON g.id = e.designation_id
  LEFT JOIN admins AS a ON a.id = l.reviewed_by
`;

function sortSql(sort, order) {
  if (sort === 'employee') {
    return `e.last_name ${order}, e.first_name ${order}, l.start_date DESC`;
  }

  if (sort === 'status') {
    return `l.status ${order}, l.start_date DESC`;
  }

  if (sort === 'leave_type') {
    return `l.leave_type ${order}, l.start_date DESC`;
  }

  if (sort === 'created_at') {
    return `l.created_at ${order}, l.id ${order}`;
  }

  return `l.start_date ${order}, l.id ${order}`;
}

function applyFilters(filters) {
  const where = [];
  const params = [];

  if (filters.employeeId) {
    where.push('l.employee_id = ?');
    params.push(filters.employeeId);
  }

  if (filters.leaveType) {
    where.push('l.leave_type = ?');
    params.push(filters.leaveType);
  }

  if (filters.status) {
    where.push('l.status = ?');
    params.push(filters.status);
  }

  if (filters.departmentId) {
    where.push('e.department_id = ?');
    params.push(filters.departmentId);
  }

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

  if (filters.from) {
    where.push('l.end_date >= ?');
    params.push(filters.from);
  }

  if (filters.to) {
    where.push('l.start_date <= ?');
    params.push(filters.to);
  }

  if (filters.year) {
    where.push('YEAR(l.start_date) = ?');
    params.push(filters.year);
  }

  if (filters.month && filters.year) {
    where.push('MONTH(l.start_date) = ?');
    params.push(filters.month);
  }

  return {
    whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params
  };
}

async function list(filters, connection) {
  const { whereSql, params } = applyFilters(filters);
  const db = executor(connection);
  const [rows] = await db.query(
    `${selectSql} ${whereSql} ORDER BY ${sortSql(filters.sort, filters.order)} LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total
     FROM leave_requests AS l
     INNER JOIN employees AS e ON e.id = l.employee_id
     ${whereSql}`,
    params
  );

  return {
    rows,
    total: Number(countRows[0].total)
  };
}

async function findById(id, connection, { lock = false } = {}) {
  const db = executor(connection);

  if (lock) {
    const [locked] = await db.query('SELECT id FROM leave_requests WHERE id = ? FOR UPDATE', [id]);
    if (locked.length === 0) {
      return null;
    }
  }

  const [rows] = await db.query(`${selectSql} WHERE l.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

async function countByEmployee(employeeId, connection) {
  const [rows] = await executor(connection).query(
    'SELECT COUNT(*) AS total FROM leave_requests WHERE employee_id = ?',
    [employeeId]
  );

  return Number(rows[0].total);
}

async function create(data, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO leave_requests
      (employee_id, leave_type, start_date, end_date, total_days, reason, status, document_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.employee_id,
      data.leave_type,
      data.start_date,
      data.end_date,
      data.total_days,
      data.reason,
      data.status || 'Pending',
      data.document_path || null
    ]
  );

  return result.insertId;
}

async function update(id, fields, connection) {
  const allowed = [
    'employee_id',
    'leave_type',
    'start_date',
    'end_date',
    'total_days',
    'reason',
    'status',
    'admin_remarks',
    'reviewed_by',
    'reviewed_at',
    'document_path'
  ];
  const entries = allowed
    .filter((key) => fields[key] !== undefined)
    .map((key) => [key, fields[key]]);

  if (entries.length === 0) {
    return false;
  }

  const assignments = entries.map(([key]) => `${key} = ?`).join(', ');
  const params = entries.map(([, value]) => value);
  params.push(id);
  const [result] = await executor(connection).query(
    `UPDATE leave_requests SET ${assignments} WHERE id = ?`,
    params
  );

  return result.affectedRows > 0;
}

async function remove(id, connection) {
  const [result] = await executor(connection).query('DELETE FROM leave_requests WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

async function findOverlap(employeeId, startDate, endDate, ignoreId, statuses, connection) {
  const placeholders = statuses.map(() => '?').join(', ');
  const params = [employeeId, endDate, startDate, ...statuses];
  let ignoreSql = '';

  if (ignoreId) {
    ignoreSql = 'AND id <> ?';
    params.push(ignoreId);
  }

  const [rows] = await executor(connection).query(
    `SELECT id, status, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
     FROM leave_requests
     WHERE employee_id = ?
       AND start_date <= ?
       AND end_date >= ?
       AND status IN (${placeholders})
       ${ignoreSql}
     LIMIT 1`,
    params
  );

  return rows[0] || null;
}

async function summary(today, connection) {
  const [rows] = await executor(connection).query(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(status = 'Pending'), 0) AS pending,
       COALESCE(SUM(status = 'Approved'), 0) AS approved,
       COALESCE(SUM(status = 'Rejected'), 0) AS rejected,
       COALESCE(SUM(CASE WHEN status = 'Approved' THEN total_days ELSE 0 END), 0) AS approved_days,
       COUNT(DISTINCT CASE
         WHEN status = 'Approved' AND start_date <= ? AND end_date >= ? THEN employee_id
       END) AS on_leave
     FROM leave_requests`,
    [today, today]
  );

  return rows[0];
}

async function recent(limit, connection) {
  const [rows] = await executor(connection).query(
    `${selectSql} ORDER BY l.created_at DESC, l.id DESC LIMIT ?`,
    [limit]
  );
  return rows;
}

async function overlappingMonth(from, to, filters, connection) {
  const where = [
    "l.status = 'Approved'",
    'l.start_date <= ?',
    'l.end_date >= ?'
  ];
  const params = [to, from];

  if (filters.departmentId) {
    where.push('e.department_id = ?');
    params.push(filters.departmentId);
  }

  const [rows] = await executor(connection).query(
    `${selectSql} WHERE ${where.join(' AND ')} ORDER BY l.start_date, e.last_name`,
    params
  );
  return rows;
}

async function onLeave(today, departmentId, connection) {
  const where = [
    "l.status = 'Approved'",
    'l.start_date <= ?',
    'l.end_date >= ?'
  ];
  const params = [today, today];

  if (departmentId) {
    where.push('e.department_id = ?');
    params.push(departmentId);
  }

  const [rows] = await executor(connection).query(
    `${selectSql} WHERE ${where.join(' AND ')} ORDER BY e.last_name, e.first_name`,
    params
  );
  return rows;
}

async function employeeChoices(connection) {
  const [rows] = await executor(connection).query(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.employment_status, d.department_name
     FROM employees AS e
     INNER JOIN departments AS d ON d.id = e.department_id
     ORDER BY e.last_name, e.first_name`
  );
  return rows;
}

async function reportRows(filters, connection) {
  const result = await list({
    ...filters,
    sort: filters.sort || 'start_date',
    order: filters.order || 'ASC',
    limit: 1000,
    offset: 0
  }, connection);
  return result.rows;
}

module.exports = {
  list,
  findById,
  countByEmployee,
  create,
  update,
  remove,
  findOverlap,
  summary,
  recent,
  overlappingMonth,
  onLeave,
  employeeChoices,
  reportRows
};
