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

describe('API v1', () => {
  before(async () => {
    assert.equal(process.env.DB_NAME, 'employee_management_test');
  });

  after(async () => {
    await pool.end();
  });

  it('rejects a protected route without a session', async () => {
    const response = await request(app).get('/api/v1/employees');
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects an invalid login', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@ems.local', password: 'wrong-password' });
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.data, undefined);
  });

  it('signs in and returns the current admin without a password hash', async () => {
    const login = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@ems.local', password: 'Admin@12345' });
    assert.equal(login.status, 200);
    assert.equal(login.body.success, true);
    assert.equal(login.body.data.email, 'admin@ems.local');
    assert.equal(login.body.data.password, undefined);

    const me = await agent.get('/api/v1/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.role, 'admin');
  });

  it('lists employees with the standardized pagination metadata', async () => {
    const response = await agent.get('/api/v1/employees?page=1&limit=2&sortBy=name&order=asc');
    assert.equal(response.status, 200);
    assert.equal(response.body.meta.currentPage, 1);
    assert.equal(response.body.meta.limit, 2);
    assert.equal(typeof response.body.meta.totalRecords, 'number');
    assert.equal(typeof response.body.meta.hasNextPage, 'boolean');
    assert.equal(response.body.meta.page, 1);
  });

  it('searches and filters employees', async () => {
    const search = await agent.get('/api/v1/employees?search=Priya');
    assert.equal(search.status, 200);
    assert.ok(search.body.data.some((row) => row.first_name === 'Priya'));

    const filtered = await agent.get('/api/v1/employees?department_id=2&status=active');
    assert.equal(filtered.status, 200);
    assert.ok(filtered.body.data.every((row) => row.department_id === 2 && row.employment_status === 'Active'));
  });

  it('creates, reads, updates, and rejects a duplicate employee', async () => {
    const departments = await agent.get('/api/v1/departments?page=1&limit=10');
    const designations = await agent.get('/api/v1/designations?department_id=2&page=1&limit=10');
    created.departmentId = departments.body.data.find((row) => row.department_name === 'Engineering').id;
    created.designationId = designations.body.data.find((row) => row.designation_name === 'Software Engineer').id;

    const payload = {
      first_name: 'Api',
      last_name: 'Tester',
      email: `api.tester.${stamp}@ems.local`,
      phone: '9000000099',
      gender: 'Other',
      date_of_birth: '1994-04-04',
      address: '9 Test Road',
      department_id: created.departmentId,
      designation_id: created.designationId,
      joining_date: '2026-02-01',
      salary: 50000,
      employment_status: 'Active'
    };

    const createdEmployee = await agent.post('/api/v1/employees').send(payload);
    assert.equal(createdEmployee.status, 201);
    created.employeeId = createdEmployee.body.data.id;

    const duplicate = await agent.post('/api/v1/employees').send(payload);
    assert.equal(duplicate.status, 409);

    const fetched = await agent.get(`/api/v1/employees/${created.employeeId}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.email, payload.email);

    const updated = await agent.put(`/api/v1/employees/${created.employeeId}`).send({ phone: '9000000088' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.phone, '9000000088');
  });

  it('rejects an invalid employee id and an invalid body', async () => {
    const missing = await agent.get('/api/v1/employees/999999');
    assert.equal(missing.status, 404);

    const invalid = await agent.post('/api/v1/employees').send({ first_name: 'A' });
    assert.equal(invalid.status, 422);
    assert.equal(invalid.body.success, false);
    assert.ok(Array.isArray(invalid.body.errors));
  });

  it('creates a department and designation, then blocks unsafe deletes', async () => {
    const department = await agent.post('/api/v1/departments').send({
      department_name: `API Dept ${stamp}`,
      description: 'Created by the v1 tests.',
      status: 'Active'
    });
    assert.equal(department.status, 201);
    created.tempDepartmentId = department.body.data.id;

    const duplicate = await agent.post('/api/v1/departments').send({
      department_name: `API Dept ${stamp}`
    });
    assert.equal(duplicate.status, 409);

    const designation = await agent.post('/api/v1/designations').send({
      department_id: created.tempDepartmentId,
      designation_name: 'API Tester',
      description: 'Temporary title'
    });
    assert.equal(designation.status, 201);
    created.tempDesignationId = designation.body.data.id;

    const blocked = await agent.delete(`/api/v1/departments/${created.tempDepartmentId}`);
    assert.equal(blocked.status, 409);
  });

  it('records attendance, rejects a duplicate day, and filters by date range', async () => {
    const createdAttendance = await agent.post('/api/v1/attendance').send({
      employee_id: created.employeeId,
      attendance_date: '2026-12-20',
      status: 'Present',
      check_in: '09:10',
      check_out: '18:00'
    });
    assert.equal(createdAttendance.status, 201);
    created.attendanceId = createdAttendance.body.data.id;

    const duplicate = await agent.post('/api/v1/attendance').send({
      employee_id: created.employeeId,
      attendance_date: '2026-12-20',
      status: 'Absent'
    });
    assert.equal(duplicate.status, 409);

    const ranged = await agent.get(`/api/v1/attendance?employee_id=${created.employeeId}&start_date=2026-12-20&end_date=2026-12-20`);
    assert.equal(ranged.status, 200);
    assert.equal(ranged.body.data.length, 1);
  });

  it('creates leave, calculates days, approves it, and reads balances', async () => {
    const leave = await agent.post('/api/v1/leaves').send({
      employee_id: created.employeeId,
      leave_type: 'Casual Leave',
      start_date: '2027-04-05',
      end_date: '2027-04-06',
      reason: 'API v1 leave test',
      total_days: 99
    });
    assert.equal(leave.status, 201);
    assert.equal(Number(leave.body.data.total_days), 2);
    created.leaveId = leave.body.data.id;

    const overlap = await agent.post('/api/v1/leaves').send({
      employee_id: created.employeeId,
      leave_type: 'Sick Leave',
      start_date: '2027-04-06',
      end_date: '2027-04-07',
      reason: 'Overlaps the casual request'
    });
    assert.equal(overlap.status, 409);

    const approved = await agent.patch(`/api/v1/leaves/${created.leaveId}/approve`).send({
      admin_remarks: 'Approved in the API test'
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.status, 'Approved');

    const again = await agent.patch(`/api/v1/leaves/${created.leaveId}/approve`).send({});
    assert.equal(again.status, 409);

    const balances = await agent.get(`/api/v1/leaves/balances?year=2027&employee_id=${created.employeeId}&leave_type=Casual%20Leave`);
    assert.equal(balances.status, 200);
    const row = balances.body.data.balances.find((item) => item.leave_type === 'Casual Leave');
    assert.equal(Number(row.used_days), 2);
  });

  it('returns dashboard statistics for a signed-in admin', async () => {
    const response = await agent.get('/api/v1/dashboard/statistics');
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(typeof response.body.data.totalEmployees, 'number');
    assert.equal(typeof response.body.data.presentToday, 'number');
    assert.equal(typeof response.body.data.absentToday, 'number');
  });

  it('rejects the unversioned API without a session', async () => {
    const response = await request(app).get('/api/departments');
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('keeps the unversioned API available for a signed-in admin', async () => {
    const response = await agent.get('/api/departments');
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });

  it('reports application and database health without credentials', async () => {
    const health = await request(app).get('/health');
    const versioned = await request(app).get('/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.message, 'Server is running');
    assert.equal(health.body.data.database, 'up');
    assert.equal(versioned.status, 200);
    assert.equal(JSON.stringify(health.body).includes('password'), false);
  });

  it('cleans up the records created by this suite', async () => {
    if (created.leaveId) {
      assert.equal((await agent.delete(`/api/v1/leaves/${created.leaveId}`)).status, 200);
    }
    if (created.attendanceId) {
      assert.equal((await agent.delete(`/api/v1/attendance/${created.attendanceId}`)).status, 200);
    }
    if (created.employeeId) {
      assert.equal((await agent.delete(`/api/v1/employees/${created.employeeId}`)).status, 200);
    }
    if (created.tempDesignationId) {
      assert.equal((await agent.delete(`/api/v1/designations/${created.tempDesignationId}`)).status, 200);
    }
    if (created.tempDepartmentId) {
      assert.equal((await agent.delete(`/api/v1/departments/${created.tempDepartmentId}`)).status, 200);
    }

    const logout = await agent.post('/api/v1/auth/logout');
    assert.equal(logout.status, 200);
    const me = await agent.get('/api/v1/auth/me');
    assert.equal(me.status, 401);
  });
});
