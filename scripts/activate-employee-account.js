require('dotenv').config();

const employeeAuthService = require('../services/employeeAuthService');
const Employee = require('../models/Employee');
const { pool } = require('../config/database');

async function main() {
  const email = String(process.env.EMPLOYEE_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.EMPLOYEE_PASSWORD || '');

  if (!email || !password) {
    throw new Error('Set EMPLOYEE_EMAIL and EMPLOYEE_PASSWORD before running this script.');
  }

  const employee = await Employee.findByEmail(email);

  if (!employee) {
    throw new Error('No employee exists with that email.');
  }

  await employeeAuthService.activateAccount(employee.id, password);
  console.log(`Portal access activated for employee ${employee.id}. The password was not printed.`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
