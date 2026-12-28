const { executor } = require('../utils/sql');

async function create({ employeeId, type, title, message }, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO employee_notifications (employee_id, type, title, message)
     VALUES (?, ?, ?, ?)`,
    [employeeId, type, title, message]
  );

  return result.insertId;
}

async function list(employeeId, { unreadOnly = false, limit = 50 } = {}, connection) {
  const params = [employeeId];
  let sql = `
    SELECT id, employee_id, type, title, message, is_read, created_at
    FROM employee_notifications
    WHERE employee_id = ?
  `;

  if (unreadOnly) {
    sql += ' AND is_read = 0';
  }

  sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
  params.push(limit);

  const [rows] = await executor(connection).query(sql, params);
  return rows.map((row) => ({
    ...row,
    is_read: Boolean(row.is_read)
  }));
}

async function unreadCount(employeeId, connection) {
  const [rows] = await executor(connection).query(
    'SELECT COUNT(*) AS total FROM employee_notifications WHERE employee_id = ? AND is_read = 0',
    [employeeId]
  );

  return Number(rows[0].total);
}

async function findOwned(id, employeeId, connection) {
  const [rows] = await executor(connection).query(
    `SELECT id, employee_id, type, title, message, is_read, created_at
     FROM employee_notifications
     WHERE id = ? AND employee_id = ?
     LIMIT 1`,
    [id, employeeId]
  );

  return rows[0] || null;
}

async function markRead(id, employeeId, connection) {
  const [result] = await executor(connection).query(
    'UPDATE employee_notifications SET is_read = 1 WHERE id = ? AND employee_id = ?',
    [id, employeeId]
  );

  return result.affectedRows > 0;
}

async function markAllRead(employeeId, connection) {
  await executor(connection).query(
    'UPDATE employee_notifications SET is_read = 1 WHERE employee_id = ? AND is_read = 0',
    [employeeId]
  );
}

module.exports = {
  create,
  list,
  unreadCount,
  findOwned,
  markRead,
  markAllRead
};
