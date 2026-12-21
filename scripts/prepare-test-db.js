require('dotenv').config();

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const TEST_DB = 'employee_management_test';

function rewrite(sql) {
  return sql.replace(/employee_management/g, TEST_DB);
}

async function main() {
  if (TEST_DB === (process.env.DB_NAME || 'employee_management')) {
    throw new Error('Refusing to prepare the development database as the test database.');
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    multipleStatements: true
  });

  try {
    const schema = rewrite(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8'));
    const seed = rewrite(fs.readFileSync(path.join(__dirname, '..', 'database', 'seed.sql'), 'utf8'));
    await connection.query(schema);
    await connection.query(seed);
    console.log(`Test database ${TEST_DB} is ready.`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
