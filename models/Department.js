const { executor, likeParam } = require('../utils/sql');

const columns = `
  d.id,
  d.department_name,
  d.description,
  d.status,
  d.created_at,
  d.updated_at,
  (SELECT COUNT(*) FROM employees AS e WHERE e.department_id = d.id) AS employee_count,
  (SELECT COUNT(*) FROM designations AS g WHERE g.department_id = d.id) AS designation_count
`;

const fromClause = `
  FROM departments AS d
`;

async function list({ search, status } = {}, connection) {
  const where = [];
  const params = [];

  if (search) {
    where.push(`(d.department_name LIKE ? ESCAPE '\\\\' OR d.description LIKE ? ESCAPE '\\\\')`);
    const like = likeParam(search);
    params.push(like, like);
  }

  if (status) {
    where.push('d.status = ?');
    params.push(status);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows] = await executor(connection).query(
    `SELECT ${columns} ${fromClause} ${whereSql} ORDER BY d.department_name ASC`,
    params
  );

  return rows;
}

function sortSql(sort, order) {
  const direction = order === 'ASC' ? 'ASC' : 'DESC';
  const columns = {
    id: `d.id ${direction}`,
    name: `d.department_name ${direction}, d.id ${direction}`,
    created_at: `d.created_at ${direction}, d.id ${direction}`,
    employee_count: `employee_count ${direction}, d.id ${direction}`,
    designation_count: `designation_count ${direction}, d.id ${direction}`
  };

  return columns[sort] || columns.name;
}

async function listPaged(filters, connection) {
  const where = [];
  const params = [];

  if (filters.search) {
    where.push(`d.department_name LIKE ? ESCAPE '\\\\'`);
    params.push(likeParam(filters.search));
  }

  if (filters.status) {
    where.push('d.status = ?');
    params.push(filters.status);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const db = executor(connection);
  const [rows] = await db.query(
    `SELECT ${columns} ${fromClause} ${whereSql} ORDER BY ${sortSql(filters.sort, filters.order)} LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM departments AS d ${whereSql}`,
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
    const [locked] = await db.query('SELECT id FROM departments WHERE id = ? FOR UPDATE', [id]);
    if (locked.length === 0) {
      return null;
    }
  }

  const [rows] = await db.query(
    `SELECT ${columns} ${fromClause} WHERE d.id = ? LIMIT 1`,
    [id]
  );

  return rows[0] || null;
}

async function findByName(name, connection) {
  const [rows] = await executor(connection).query(
    'SELECT id, department_name FROM departments WHERE department_name = ? LIMIT 1',
    [name]
  );

  return rows[0] || null;
}

async function create(data, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO departments (department_name, description, status)
     VALUES (?, ?, ?)`,
    [data.department_name, data.description || null, data.status || 'Active']
  );

  return result.insertId;
}

async function update(id, fields, connection) {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);

  if (entries.length === 0) {
    return false;
  }

  const assignments = entries.map(([key]) => `${key} = ?`).join(', ');
  const params = entries.map(([, value]) => value);
  params.push(id);

  const [result] = await executor(connection).query(
    `UPDATE departments SET ${assignments} WHERE id = ?`,
    params
  );

  return result.affectedRows > 0;
}

async function remove(id, connection) {
  const [result] = await executor(connection).query('DELETE FROM departments WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = {
  list,
  listPaged,
  findById,
  findByName,
  create,
  update,
  remove
};
