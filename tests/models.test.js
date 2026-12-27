process.env.DB_NAME = 'employee_management_test';
require('dotenv').config();
process.env.DB_NAME = 'employee_management_test';

const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { pool } = require('../config/database');
const Employee = require('../models/Employee');
const Department = require('../models/Department');
const Designation = require('../models/Designation');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const LeaveBalance = require('../models/LeaveBalance');

describe('models', () => {
  after(async () => {
    await pool.end();
  });

  it('reads a seeded employee with department and designation names', async () => {
    const employee = await Employee.findByEmail('priya.sharma@ems.local');
    assert.ok(employee);
    const full = await Employee.findById(employee.id);
    assert.equal(full.first_name, 'Priya');
    assert.equal(full.department_name, 'Human Resources');
    assert.equal(full.designation_name, 'HR Manager');
  });

  it('returns null for a missing employee, department, and designation', async () => {
    assert.equal(await Employee.findById(999999), null);
    assert.equal(await Department.findById(999999), null);
    assert.equal(await Designation.findById(999999), null);
    assert.equal(await Attendance.findById(999999), null);
    assert.equal(await Leave.findById(999999), null);
  });

  it('finds a department by unique name', async () => {
    const department = await Department.findByName('Engineering');
    assert.equal(department.department_name, 'Engineering');
  });

  it('finds a designation inside its department', async () => {
    const department = await Department.findByName('Engineering');
    const designation = await Designation.findByDepartmentAndName(department.id, 'Software Engineer');
    assert.equal(designation.designation_name, 'Software Engineer');
  });

  it('reads leave balances for the seeded year', async () => {
    const employee = await Employee.findByEmail('priya.sharma@ems.local');
    const balance = await LeaveBalance.findBalance(employee.id, 'Casual Leave', 2026);
    assert.ok(balance);
    assert.ok(Number(balance.allocated_days) > 0);
  });
});
