function codeFromRows(rows) {
  const latest = rows[0] ? Number(String(rows[0].employee_code).replace(/^EMP/i, '')) : 0;
  const next = Number.isFinite(latest) ? latest + 1 : 1;
  return `EMP${String(next).padStart(3, '0')}`;
}

const nextCodeSql = `
  SELECT employee_code
  FROM employees
  WHERE employee_code LIKE 'EMP%'
  ORDER BY CAST(SUBSTRING(employee_code, 4) AS UNSIGNED) DESC
  LIMIT 1
`;

async function generateEmployeeCode(connection) {
  const [rows] = await connection.query(`${nextCodeSql} FOR UPDATE`);
  return codeFromRows(rows);
}

async function peekNextEmployeeCode() {
  const { pool } = require('../config/database');
  const [rows] = await pool.query(nextCodeSql);
  return codeFromRows(rows);
}

module.exports = {
  generateEmployeeCode,
  peekNextEmployeeCode
};
