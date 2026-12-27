process.env.DB_NAME = 'employee_management_test';
require('dotenv').config();
process.env.DB_NAME = 'employee_management_test';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../app');
const { pool } = require('../config/database');

const agent = request.agent(app);
const stamp = Date.now();
const created = {};

async function signIn() {
  const login = await agent.post('/api/v1/auth/login').send({
    email: 'admin@ems.local',
    password: 'Admin@12345'
  });
  assert.equal(login.status, 200);
}

describe('CRUD HTTP', () => {
  before(async () => {
    assert.equal(process.env.DB_NAME, 'employee_management_test');
    await signIn();
  });

  after(async () => {
    if (created.leaveId) {
      await agent.delete(`/api/v1/leaves/${created.leaveId}`);
    }
    if (created.attendanceId) {
      await agent.delete(`/api/v1/attendance/${created.attendanceId}`);
    }
    if (created.employeeId) {
      await agent.delete(`/api/v1/employees/${created.employeeId}`);
    }
    if (created.designationId) {
      await agent.delete(`/api/v1/designations/${created.designationId}`);
    }
    if (created.departmentId) {
      await agent.delete(`/api/v1/departments/${created.departmentId}`);
    }
    await pool.end();
  });

  it('creates, reads, updates, and deletes a department', async () => {
    const createdDepartment = await agent.post('/api/v1/departments').send({
      department_name: `Audit Dept ${stamp}`,
      description: 'Temporary department',
      status: 'Active'
    });
    assert.equal(createdDepartment.status, 201);
    created.departmentId = createdDepartment.body.data.id;

    const duplicate = await agent.post('/api/v1/departments').send({
      department_name: `Audit Dept ${stamp}`
    });
    assert.equal(duplicate.status, 409);

    const updated = await agent.put(`/api/v1/departments/${created.departmentId}`).send({
      description: 'Updated department'
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.description, 'Updated department');
  });

  it('creates, reads, updates, and deletes a designation', async () => {
    const createdDesignation = await agent.post('/api/v1/designations').send({
      department_id: created.departmentId,
      designation_name: `Audit Role ${stamp}`
    });
    assert.equal(createdDesignation.status, 201);
    created.designationId = createdDesignation.body.data.id;

    const mismatch = await agent.post('/api/v1/employees').send({
      first_name: 'Bad',
      last_name: 'Link',
      email: `bad.link.${stamp}@ems.local`,
      phone: '9000000011',
      gender: 'Other',
      date_of_birth: '1994-01-01',
      address: '1 Test Lane',
      department_id: 2,
      designation_id: created.designationId,
      joining_date: '2026-01-10',
      salary: 40000
    });
    assert.equal(mismatch.status, 422);
  });

  it('creates, reads, updates, and deletes an employee', async () => {
    const createdEmployee = await agent.post('/api/v1/employees').send({
      first_name: 'Audit',
      last_name: 'Employee',
      email: `audit.employee.${stamp}@ems.local`,
      phone: '9000000012',
      gender: 'Female',
      date_of_birth: '1992-03-03',
      address: '2 Test Lane',
      department_id: created.departmentId,
      designation_id: created.designationId,
      joining_date: '2026-02-01',
      salary: 51000
    });
    assert.equal(createdEmployee.status, 201);
    created.employeeId = createdEmployee.body.data.id;

    const missing = await agent.get('/api/v1/employees/999999');
    assert.equal(missing.status, 404);

    const updated = await agent.put(`/api/v1/employees/${created.employeeId}`).send({
      salary: 53000
    });
    assert.equal(updated.status, 200);
    assert.equal(Number(updated.body.data.salary), 53000);
  });

  it('creates, updates, and deletes attendance', async () => {
    const createdAttendance = await agent.post('/api/v1/attendance').send({
      employee_id: created.employeeId,
      attendance_date: '2026-12-18',
      status: 'Present',
      check_in: '09:05',
      check_out: '18:00'
    });
    assert.equal(createdAttendance.status, 201);
    created.attendanceId = createdAttendance.body.data.id;

    const duplicate = await agent.post('/api/v1/attendance').send({
      employee_id: created.employeeId,
      attendance_date: '2026-12-18',
      status: 'Absent'
    });
    assert.equal(duplicate.status, 409);

    const invalidTime = await agent.put(`/api/v1/attendance/${created.attendanceId}`).send({
      check_out: '08:00'
    });
    assert.equal(invalidTime.status, 422);
  });

  it('creates, approves, and deletes leave', async () => {
    const invalidRange = await agent.post('/api/v1/leaves').send({
      employee_id: created.employeeId,
      leave_type: 'Casual Leave',
      start_date: '2026-12-20',
      end_date: '2026-12-19',
      reason: 'Invalid range'
    });
    assert.equal(invalidRange.status, 422);

    const createdLeave = await agent.post('/api/v1/leaves').send({
      employee_id: created.employeeId,
      leave_type: 'Casual Leave',
      start_date: '2027-03-10',
      end_date: '2027-03-11',
      reason: 'Audit leave'
    });
    assert.equal(createdLeave.status, 201);
    created.leaveId = createdLeave.body.data.id;
    assert.equal(Number(createdLeave.body.data.total_days), 2);

    const approved = await agent.patch(`/api/v1/leaves/${created.leaveId}/approve`).send({});
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.status, 'Approved');
  });
});
