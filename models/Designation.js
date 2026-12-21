const { executor, likeParam } = require('../utils/sql');

const selectSql = `
  SELECT
    g.id,
    g.department_id,
    d.department_name,
    g.designation_name,
    g.description,
    g.created_at,
    g.updated_at,
    (SELECT COUNT(*) FROM employees AS e WHERE e.designation_id = g.id) AS employee_count
  FROM designations AS g
  INNER JOIN departments AS d ON d.id = g.department_id
`;

async function list({ departmentId, search } = {}, connection) {
  const where = [];
  const params = [];

  if (departmentId) {
    where.push('g.department_id = ?');
    params.push(departmentId);
  }

  if (search) {
    where.push(`(g.designation_name LIKE ? ESCAPE '\\\\' OR g.description LIKE ? ESCAPE '\\\\')`);
    const like = likeParam(search);
    params.push(like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rows] = await executor(connection).query(
    `${selectSql} ${whereSql} ORDER BY d.department_name ASC, g.designation_name ASC`,
    params
  );

  return rows;
}

function sortSql(sort, order) {
  const direction = order === 'ASC' ? 'ASC' : 'DESC';
  const columns = {
    id: `g.id ${direction}`,
    name: `g.designation_name ${direction}, d.department_name ${direction}, g.id ${direction}`,
    department: `d.department_name ${direction}, g.designation_name ${direction}, g.id ${direction}`,
    created_at: `g.created_at ${direction}, g.id ${direction}`,
    employee_count: `employee_count ${direction}, g.id ${direction}`
  };

  return columns[sort] || columns.name;
}

async function listPaged(filters, connection) {
  const where = [];
  const params = [];

  if (filters.departmentId) {
    where.push('g.department_id = ?');
    params.push(filters.departmentId);
  }

  if (filters.search) {
    where.push(`g.designation_name LIKE ? ESCAPE '\\\\'`);
    params.push(likeParam(filters.search));
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const db = executor(connection);
  const [rows] = await db.query(
    `${selectSql} ${whereSql} ORDER BY ${sortSql(filters.sort, filters.order)} LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );
  const [countRows] = await db.query(
    `SELECT COUNT(*) AS total FROM designations AS g ${whereSql}`,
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
    const [locked] = await db.query('SELECT id FROM designations WHERE id = ? FOR UPDATE', [id]);
    if (locked.length === 0) {
      return null;
    }
  }

  const [rows] = await db.query(`${selectSql} WHERE g.id = ? LIMIT 1`, [id]);

  return rows[0] || null;
}

async function findByDepartmentAndName(departmentId, name, connection) {
  const [rows] = await executor(connection).query(
    `SELECT id, department_id, designation_name
     FROM designations
     WHERE department_id = ? AND designation_name = ?
     LIMIT 1`,
    [departmentId, name]
  );

  return rows[0] || null;
}

async function create(data, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO designations (department_id, designation_name, description)
     VALUES (?, ?, ?)`,
    [data.department_id, data.designation_name, data.description || null]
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
    `UPDATE designations SET ${assignments} WHERE id = ?`,
    params
  );

  return result.affectedRows > 0;
}

async function remove(id, connection) {
  const [result] = await executor(connection).query('DELETE FROM designations WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

async function countByDepartment(departmentId, connection) {
  const [rows] = await executor(connection).query(
    'SELECT COUNT(*) AS total FROM designations WHERE department_id = ?',
    [departmentId]
  );

  return Number(rows[0].total);
}

module.exports = {
  list,
  listPaged,
  findById,
  findByDepartmentAndName,
  create,
  update,
  remove,
  countByDepartment
};
