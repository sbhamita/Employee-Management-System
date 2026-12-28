process.env.DB_NAME = 'employee_management_test';
require('dotenv').config();
process.env.DB_NAME = 'employee_management_test';
process.env.NODE_ENV = 'test';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../app');
const { pool } = require('../config/database');
const employeeAuthService = require('../services/employeeAuthService');

async function csrf(agent) {
  const response = await agent.get('/api/v1/employee/auth/csrf');
  assert.equal(response.status, 200);
  return response.body.data.csrfToken;
}

async function login(agent, identifier = 'priya.sharma@ems.local', password = 'Employee@12345') {
  const token = await csrf(agent);
  const response = await agent
    .post('/api/v1/employee/auth/login')
    .set('X-CSRF-Token', token)
    .send({ identifier, password });
  return response;
}

describe('Employee portal API', () => {
  const priya = request.agent(app);
  const arjun = request.agent(app);

  before(async () => {
    assert.equal(process.env.DB_NAME, 'employee_management_test');
  });

  after(async () => {
    await pool.end();
  });

  it('rejects employee APIs without a session', async () => {
    const response = await request(app).get('/api/v1/employee/dashboard');
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects an invalid employee login', async () => {
    const agent = request.agent(app);
    const response = await login(agent, 'priya.sharma@ems.local', 'wrong-password');
    assert.equal(response.status, 401);
    assert.equal(response.body.data, undefined);
  });

  it('signs in with email or employee code and hides the password hash', async () => {
    const emailLogin = await login(priya);
    assert.equal(emailLogin.status, 200);
    assert.equal(emailLogin.body.data.employee.email, 'priya.sharma@ems.local');
    assert.equal(emailLogin.body.data.employee.password_hash, undefined);
    assert.equal(emailLogin.body.data.employee.salary, undefined);

    const codeLogin = await login(arjun, 'EMP002');
    assert.equal(codeLogin.status, 200);
    assert.equal(codeLogin.body.data.employee.employee_code, 'EMP002');
  });

  it('returns dashboard, profile, attendance, and leave data for the signed-in employee', async () => {
    const dashboard = await priya.get('/api/v1/employee/dashboard');
    assert.equal(dashboard.status, 200);
    assert.equal(dashboard.body.data.employee.employee_code, 'EMP001');
    assert.equal(typeof dashboard.body.data.stats.presentDays, 'number');

    const profile = await priya.get('/api/v1/employee/profile');
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.salary, undefined);

    const attendance = await priya.get('/api/v1/employee/attendance?month=2026-12');
    assert.equal(attendance.status, 200);
    assert.ok(Array.isArray(attendance.body.data.rows));

    const leaves = await priya.get('/api/v1/employee/leaves');
    assert.equal(leaves.status, 200);
    assert.ok(Array.isArray(leaves.body.data.rows));
  });

  it('prevents one employee from reading another employee leave or attendance record', async () => {
    const arjunLeaves = await arjun.get('/api/v1/employee/leaves');
    const foreignLeave = arjunLeaves.body.data.rows[0];
    assert.ok(foreignLeave);

    const stolenLeave = await priya.get(`/api/v1/employee/leaves/${foreignLeave.id}`);
    assert.equal(stolenLeave.status, 404);

    const [attendanceRows] = await pool.query(
      'SELECT id FROM attendance WHERE employee_id = (SELECT id FROM employees WHERE employee_code = ?) LIMIT 1',
      ['EMP002']
    );
    const stolenAttendance = await priya.get(`/api/v1/employee/attendance/${attendanceRows[0].id}`);
    assert.equal(stolenAttendance.status, 404);
  });

  it('updates only permitted profile fields', async () => {
    const token = (await priya.get('/api/v1/employee/auth/me')).body.data;
    assert.equal(token.employee_code, 'EMP001');
    const csrfToken = await csrf(priya);
    const response = await priya
      .patch('/api/v1/employee/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        phone: '9876500001',
        address: '99 Park Street, Kolkata',
        salary: 1,
        department_id: 2
      });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.phone, '9876500001');
    assert.equal(response.body.data.department_name, 'Human Resources');
  });

  it('applies and cancels a pending leave request', async () => {
    const csrfToken = await csrf(priya);
    const created = await priya
      .post('/api/v1/employee/leaves')
      .set('X-CSRF-Token', csrfToken)
      .send({
        leave_type: 'Casual Leave',
        start_date: '2026-12-28',
        end_date: '2026-12-28',
        reason: 'Personal appointment'
      });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.status, 'Pending');
    assert.equal(created.body.data.employee_id, created.body.data.employee_id);

    const cancelled = await priya
      .patch(`/api/v1/employee/leaves/${created.body.data.id}/cancel`)
      .set('X-CSRF-Token', csrfToken);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.status, 'Cancelled');
  });

  it('does not let an admin session use employee APIs', async () => {
    const admin = request.agent(app);
    const loginResponse = await admin
      .post('/api/v1/auth/login')
      .send({ email: 'admin@ems.local', password: 'Admin@12345' });
    assert.equal(loginResponse.status, 200);

    const dashboard = await admin.get('/api/v1/employee/dashboard');
    assert.equal(dashboard.status, 401);
  });

  it('creates a reset token without revealing whether the email exists', async () => {
    const agent = request.agent(app);
    const token = await csrf(agent);
    const missing = await agent
      .post('/api/v1/employee/auth/forgot-password')
      .set('X-CSRF-Token', token)
      .send({ email: 'missing@ems.local' });
    const present = await agent
      .post('/api/v1/employee/auth/forgot-password')
      .set('X-CSRF-Token', token)
      .send({ email: 'neha.kapoor@ems.local' });

    assert.equal(missing.status, 200);
    assert.equal(present.status, 200);
    assert.equal(missing.body.message, present.body.message);

    const reset = await employeeAuthService.requestReset('neha.kapoor@ems.local');
    assert.ok(reset.token);
    await employeeAuthService.resetPassword(reset.token, 'Employee@12345');
  });

  it('registers a new employee as pending and hashes the password', async () => {
    const agent = request.agent(app);
    const token = await csrf(agent);
    const email = `new.employee.${Date.now()}@ems.local`;
    const response = await agent
      .post('/api/v1/employee/auth/register')
      .set('X-CSRF-Token', token)
      .send({
        first_name: 'Kiran',
        last_name: 'Bose',
        gender: 'Female',
        date_of_birth: '1995-05-05',
        email,
        phone: '9876500099',
        address: '21 College Street, Kolkata',
        department_id: 1,
        designation_id: 2,
        password: 'Employee@12345',
        confirm_password: 'Employee@12345',
        accepted_terms: true
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.data.status, 'Pending');
    assert.equal(response.body.data.password_hash, undefined);
    assert.match(response.body.data.employee_code, /^EMP\d+$/);

    const [rows] = await pool.query(
      'SELECT password_hash, account_status FROM employees WHERE email = ?',
      [email]
    );
    assert.equal(rows[0].account_status, 'Pending');
    assert.notEqual(rows[0].password_hash, 'Employee@12345');
    assert.match(rows[0].password_hash, /^\$2[aby]\$/);

    const pendingLogin = await login(agent, email, 'Employee@12345');
    assert.equal(pendingLogin.status, 403);
    assert.match(pendingLogin.body.message, /administrator approval/);

    const duplicate = await agent
      .post('/api/v1/employee/auth/register')
      .set('X-CSRF-Token', token)
      .send({
        first_name: 'Kiran',
        last_name: 'Bose',
        gender: 'Female',
        date_of_birth: '1995-05-05',
        email,
        phone: '9876500099',
        address: '21 College Street, Kolkata',
        employee_code: response.body.data.employee_code,
        password: 'Employee@12345',
        confirm_password: 'Employee@12345',
        accepted_terms: true
      });
    assert.equal(duplicate.status, 201);
    assert.equal(duplicate.body.data.linked, true);

    const [countRows] = await pool.query('SELECT COUNT(*) AS total FROM employees WHERE email = ?', [email]);
    assert.equal(Number(countRows[0].total), 1);

    const [employeeRows] = await pool.query('SELECT id FROM employees WHERE email = ?', [email]);
    await employeeAuthService.reviewRegistration(employeeRows[0].id, 'approve');
    const approvedLogin = await login(agent, email, 'Employee@12345');
    assert.equal(approvedLogin.status, 200);
    assert.equal(approvedLogin.body.data.employee.email, email);
  });

  it('rejects a disabled employee login', async () => {
    const agent = request.agent(app);
    const response = await login(agent, 'vikram.singh@ems.local', 'Employee@12345');
    assert.equal(response.status, 401);
  });

  it('logs out and then rejects the dashboard', async () => {
    const csrfToken = await csrf(priya);
    const logout = await priya.post('/api/v1/employee/auth/logout').set('X-CSRF-Token', csrfToken);
    assert.equal(logout.status, 200);
    const dashboard = await priya.get('/api/v1/employee/dashboard');
    assert.equal(dashboard.status, 401);
  });
});
