const { executor } = require('../utils/sql');

const authSelect = `
  SELECT
    e.id,
    e.employee_code,
    e.first_name,
    e.last_name,
    e.email,
    e.password_hash,
    e.account_status,
    e.employment_status,
    e.profile_image,
    e.failed_login_attempts,
    e.locked_until,
    e.department_id,
    d.department_name,
    e.designation_id,
    g.designation_name
  FROM employees AS e
  INNER JOIN departments AS d ON d.id = e.department_id
  INNER JOIN designations AS g ON g.id = e.designation_id
`;

async function findForLogin(identifier, connection) {
  const value = String(identifier || '').trim();
  const [rows] = await executor(connection).query(
    `${authSelect} WHERE e.email = ? OR e.employee_code = ? LIMIT 1`,
    [value.toLowerCase(), value.toUpperCase()]
  );

  return rows[0] || null;
}

async function findByCode(employeeCode, connection) {
  const [rows] = await executor(connection).query(
    `${authSelect} WHERE e.employee_code = ? LIMIT 1`,
    [String(employeeCode || '').trim().toUpperCase()]
  );

  return rows[0] || null;
}

async function findByEmail(email, connection) {
  const [rows] = await executor(connection).query(
    `${authSelect} WHERE e.email = ? LIMIT 1`,
    [String(email || '').trim().toLowerCase()]
  );

  return rows[0] || null;
}

async function findSessionEmployee(id, connection) {
  const [rows] = await executor(connection).query(
    `${authSelect} WHERE e.id = ? LIMIT 1`,
    [id]
  );

  return rows[0] || null;
}

async function recordFailedLogin(id, attempts, lockedUntil, connection) {
  await executor(connection).query(
    'UPDATE employees SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
    [attempts, lockedUntil, id]
  );
}

async function clearFailedLogins(id, connection) {
  await executor(connection).query(
    'UPDATE employees SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
    [id]
  );
}

async function recordLogin(id, connection) {
  await executor(connection).query(
    'UPDATE employees SET last_login_at = NOW(), failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
    [id]
  );
}

async function setPassword(id, passwordHash, accountStatus, connection) {
  await executor(connection).query(
    `UPDATE employees
     SET password_hash = ?, account_status = ?, password_changed_at = NOW(),
         failed_login_attempts = 0, locked_until = NULL
     WHERE id = ?`,
    [passwordHash, accountStatus, id]
  );
}

async function listRegistrations(connection) {
  const [rows] = await executor(connection).query(
    `SELECT
       e.id,
       e.employee_code,
       e.first_name,
       e.last_name,
       e.email,
       e.phone,
       e.account_status,
       d.department_name,
       g.designation_name,
       e.created_at,
       e.updated_at
     FROM employees AS e
     INNER JOIN departments AS d ON d.id = e.department_id
     INNER JOIN designations AS g ON g.id = e.designation_id
     WHERE e.password_hash IS NOT NULL
       AND e.account_status IN ('Pending', 'Rejected')
     ORDER BY e.updated_at DESC, e.id DESC`
  );

  return rows;
}

async function setAccountStatus(id, accountStatus, connection) {
  await executor(connection).query(
    'UPDATE employees SET account_status = ? WHERE id = ?',
    [accountStatus, id]
  );
}

async function createReset(employeeId, tokenHash, expiresAt, connection) {
  await executor(connection).query(
    'UPDATE employee_password_resets SET used_at = NOW() WHERE employee_id = ? AND used_at IS NULL',
    [employeeId]
  );
  await executor(connection).query(
    'INSERT INTO employee_password_resets (employee_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [employeeId, tokenHash, expiresAt]
  );
}

async function findValidReset(tokenHash, connection) {
  const [rows] = await executor(connection).query(
    `SELECT id, employee_id, token_hash, expires_at, used_at
     FROM employee_password_resets
     WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
     LIMIT 1`,
    [tokenHash]
  );

  return rows[0] || null;
}

async function markResetUsed(id, connection) {
  await executor(connection).query(
    'UPDATE employee_password_resets SET used_at = NOW() WHERE id = ?',
    [id]
  );
}

module.exports = {
  findForLogin,
  findByCode,
  findByEmail,
  findSessionEmployee,
  listRegistrations,
  recordFailedLogin,
  clearFailedLogins,
  recordLogin,
  setPassword,
  setAccountStatus,
  createReset,
  findValidReset,
  markResetUsed
};
