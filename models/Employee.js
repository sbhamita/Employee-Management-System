const { executor, likeParam } = require('../utils/sql');

const selectSql = `
  SELECT
    e.id,
    e.employee_code,
    e.first_name,
    e.last_name,
    e.email,
    e.phone,
    e.gender,
    DATE_FORMAT(e.date_of_birth, '%Y-%m-%d') AS date_of_birth,
    e.address,
    e.department_id,
    d.department_name,
    e.designation_id,
    g.designation_name,
    DATE_FORMAT(e.joining_date, '%Y-%m-%d') AS joining_date,
    e.salary,
    e.employment_status,
    e.profile_image,
    e.account_status,
    (e.password_hash IS NOT NULL) AS has_portal_password,
    e.password_changed_at,
    e.last_login_at,
    e.created_at,
    e.updated_at
  FROM employees AS e
  INNER JOIN departments AS d ON d.id = e.department_id
  INNER JOIN designations AS g ON g.id = e.designation_id
`;

function sortSql(sort, order) {
  if (sort === 'name') {
    return `e.last_name ${order}, e.first_name ${order}, e.id ${order}`;
  }

  if (sort === 'id') {
    return `e.id ${order}`;
  }

  return `e.joining_date ${order}, e.id ${order}`;
}

async function list(filters, connection) {
  const where = [];
  const params = [];

  if (filters.search) {
    where.push(`(
      e.first_name LIKE ? ESCAPE '\\\\'
      OR e.last_name LIKE ? ESCAPE '\\\\'
      OR CONCAT(e.first_name, ' ', e.last_name) LIKE ? ESCAPE '\\\\'
      OR e.email LIKE ? ESCAPE '\\\\'
      OR e.phone LIKE ? ESCAPE '\\\\'
      OR e.employee_code LIKE ? ESCAPE '\\\\'
    )`);
    const like = likeParam(filters.search);
    params.push(like, like, like, like, like, like);
  }

  if (filters.departmentId) {
    where.push('e.department_id = ?');
    params.push(filters.departmentId);
  }

  if (filters.designationId) {
    where.push('e.designation_id = ?');
    params.push(filters.designationId);
  }

  if (filters.status) {
    where.push('e.employment_status = ?');
    params.push(filters.status);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const db = executor(connection);
  const [rows] = await db.query(
    `${selectSql} ${whereSql} ORDER BY ${sortSql(filters.sort, filters.order)} LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM employees AS e ${whereSql}`,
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
    const [locked] = await db.query('SELECT id FROM employees WHERE id = ? FOR UPDATE', [id]);
    if (locked.length === 0) {
      return null;
    }
  }

  const [rows] = await db.query(`${selectSql} WHERE e.id = ? LIMIT 1`, [id]);

  return rows[0] || null;
}

async function findByEmail(email, connection) {
  const [rows] = await executor(connection).query(
    'SELECT id, email FROM employees WHERE email = ? LIMIT 1',
    [email]
  );

  return rows[0] || null;
}

async function findByCode(employeeCode, connection) {
  const [rows] = await executor(connection).query(
    'SELECT id, employee_code, email FROM employees WHERE employee_code = ? LIMIT 1',
    [employeeCode]
  );

  return rows[0] || null;
}

async function countByDepartment(departmentId, connection) {
  const [rows] = await executor(connection).query(
    'SELECT COUNT(*) AS total FROM employees WHERE department_id = ?',
    [departmentId]
  );

  return Number(rows[0].total);
}

async function countByDesignation(designationId, connection) {
  const [rows] = await executor(connection).query(
    'SELECT COUNT(*) AS total FROM employees WHERE designation_id = ?',
    [designationId]
  );

  return Number(rows[0].total);
}

async function create(data, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO employees (
      employee_code, first_name, last_name, email, phone, gender, date_of_birth,
      address, department_id, designation_id, joining_date, salary, employment_status, profile_image
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.employee_code,
      data.first_name,
      data.last_name,
      data.email,
      data.phone,
      data.gender,
      data.date_of_birth,
      data.address,
      data.department_id,
      data.designation_id,
      data.joining_date,
      data.salary,
      data.employment_status,
      data.profile_image || null
    ]
  );

  return result.insertId;
}

async function update(id, fields, connection) {
  const allowed = [
    'first_name',
    'last_name',
    'email',
    'phone',
    'gender',
    'date_of_birth',
    'address',
    'department_id',
    'designation_id',
    'joining_date',
    'salary',
    'employment_status',
    'profile_image'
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
    `UPDATE employees SET ${assignments} WHERE id = ?`,
    params
  );

  return result.affectedRows > 0;
}

async function remove(id, connection) {
  const [result] = await executor(connection).query('DELETE FROM employees WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = {
  list,
  findById,
  findByEmail,
  findByCode,
  countByDepartment,
  countByDesignation,
  create,
  update,
  remove
};
