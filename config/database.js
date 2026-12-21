const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'employee_management',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE) || 10,
  queueLimit: 0,
  connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT_MS) || 10000,
  enableKeepAlive: true,
  charset: 'utf8mb4',
  decimalNumbers: true,
  multipleStatements: false
});

const logger = require('../utils/logger');

pool.pool.on('error', (error) => {
  logger.error('Unexpected MySQL pool error. The database password was not logged.', {
    code: error.code || 'unknown'
  });
});

function describeConnectionError(error) {
  const code = error.code || '';
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || 3306;
  const user = process.env.DB_USER || 'root';
  const database = process.env.DB_NAME || 'employee_management';

  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT' || code === 'ECONNRESET') {
    return `Cannot reach MySQL at ${host}:${port}. Start MySQL in the XAMPP Control Panel, then try again.`;
  }

  if (code === 'ER_ACCESS_DENIED_ERROR') {
    return `MySQL rejected user "${user}" at ${host}. Check DB_USER and DB_PASSWORD in .env. The password was not logged.`;
  }

  if (code === 'ER_BAD_DB_ERROR') {
    return `MySQL is running, but database "${database}" does not exist. Import database/schema.sql in phpMyAdmin.`;
  }

  if (code === 'PROTOCOL_CONNECTION_LOST') {
    return 'MySQL closed the connection. Confirm that MySQL is still running in XAMPP.';
  }

  return `MySQL connection failed (${code || 'unknown'}): ${error.message}`;
}

async function testConnection() {
  const connection = await pool.getConnection();

  try {
    const [rows] = await connection.query(
      'SELECT DATABASE() AS databaseName, 1 AS ok'
    );
    return rows[0];
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  testConnection,
  describeConnectionError
};
