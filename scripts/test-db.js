require('dotenv').config();

const {
  pool,
  testConnection,
  describeConnectionError
} = require('../config/database');

const EXPECTED_TABLES = [
  'admins',
  'departments',
  'designations',
  'employees',
  'attendance',
  'leave_requests',
  'leave_allocations',
  'leave_balances'
];

async function main() {
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || 3306;
  const user = process.env.DB_USER || 'root';
  const database = process.env.DB_NAME || 'employee_management';

  console.log(`Checking MySQL at ${host}:${port} as "${user}" for database "${database}".`);

  try {
    const info = await testConnection();
    console.log(`MySQL is running. Connected to database "${info.databaseName}".`);

    const [tableRows] = await pool.query('SHOW TABLES');
    const tableNames = tableRows.map((row) => Object.values(row)[0]);
    const missing = EXPECTED_TABLES.filter((name) => !tableNames.includes(name));

    if (missing.length > 0) {
      console.error(`Connected, but these tables are missing: ${missing.join(', ')}.`);
      console.error('Import database/schema.sql, then database/seed.sql.');
      process.exitCode = 1;
      return;
    }

    console.log(`Found all ${EXPECTED_TABLES.length} tables: ${EXPECTED_TABLES.join(', ')}.`);

    const [admins] = await pool.query(
      'SELECT id, name, email, role FROM admins WHERE email = ? LIMIT 1',
      ['admin@ems.local']
    );

    if (admins.length === 0) {
      console.error('Tables exist, but the default admin account is missing. Import database/seed.sql.');
      process.exitCode = 1;
      return;
    }

    console.log(`Default admin account is present: ${admins[0].email} (${admins[0].role}).`);
    console.log('The admin password was not displayed.');
  } catch (error) {
    console.error(describeConnectionError(error));
    process.exitCode = 1;
  } finally {
    try {
      await pool.end();
    } catch (error) {
      console.error(`MySQL pool did not close cleanly: ${error.message}`);
    }
  }
}

main();
