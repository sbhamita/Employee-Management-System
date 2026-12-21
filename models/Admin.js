const { pool } = require('../config/database');

async function findByEmail(email) {
  const [rows] = await pool.query(
    `SELECT id, name, email, password, role, failed_login_attempts, locked_until, created_at, updated_at
     FROM admins WHERE email = ? LIMIT 1`,
    [email]
  );

  return rows[0] || null;
}

async function listPublic() {
  const [rows] = await pool.query(
    `SELECT id, name, email, role, DATE_FORMAT(created_at, '%Y-%m-%d') AS created_on
     FROM admins
     ORDER BY name ASC, id ASC`
  );

  return rows;
}

async function findPublicById(id) {
  const [rows] = await pool.query(
    'SELECT id, name, email, role, created_at, updated_at FROM admins WHERE id = ? LIMIT 1',
    [id]
  );

  return rows[0] || null;
}

async function create({ name, email, passwordHash, role }) {
  const [result] = await pool.query(
    'INSERT INTO admins (name, email, password, role) VALUES (?, ?, ?, ?)',
    [name, email, passwordHash, role]
  );

  return result.insertId;
}

async function removeByEmail(email) {
  const [result] = await pool.query('DELETE FROM admins WHERE email = ?', [email]);
  return result.affectedRows > 0;
}

async function recordFailedLogin(id, attempts, lockedUntil) {
  await pool.query(
    'UPDATE admins SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
    [attempts, lockedUntil, id]
  );
}

async function clearFailedLogins(id) {
  await pool.query(
    'UPDATE admins SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
    [id]
  );
}

module.exports = {
  findByEmail,
  listPublic,
  findPublicById,
  create,
  removeByEmail,
  recordFailedLogin,
  clearFailedLogins
};
