process.env.DB_NAME = 'employee_management_test';
require('dotenv').config();
process.env.DB_NAME = 'employee_management_test';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../app');
const { pool } = require('../config/database');

const agent = request.agent(app);

describe('Security', () => {
  before(async () => {
    assert.equal(process.env.DB_NAME, 'employee_management_test');
  });

  after(async () => {
    await pool.end();
  });

  it('rejects protected admin pages and APIs without a session', async () => {
    const page = await request(app).get('/admin/employees');
    const api = await request(app).get('/api/v1/employees');
    const legacy = await request(app).get('/api/employees');
    const upload = await request(app).get('/uploads/employees/missing.png');

    assert.equal(page.status, 302);
    assert.equal(page.headers.location, '/admin/login');
    assert.equal(api.status, 401);
    assert.equal(legacy.status, 401);
    assert.equal(upload.status, 401);
  });

  it('signs in, regenerates a session, and hides the password hash', async () => {
    const loginPage = await agent.get('/admin/login');
    const before = loginPage.headers['set-cookie'];
    const csrf = /name="_csrf" value="([^"]+)"/.exec(loginPage.text)[1];
    const login = await agent
      .post('/admin/login')
      .type('form')
      .send({ email: 'admin@ems.local', password: 'Admin@12345', _csrf: csrf });

    assert.equal(login.status, 302);
    assert.notDeepEqual(login.headers['set-cookie'], before);

    const me = await agent.get('/api/v1/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.password, undefined);
    assert.equal(JSON.stringify(me.body).includes('$2'), false);
  });

  it('rejects a forged admin form and a SQL injection search', async () => {
    const forged = await agent.post('/admin/employees').type('form').send({ first_name: 'NoCsrf' });
    assert.equal(forged.status, 403);

    const search = await agent.get("/api/v1/employees?search=' OR 1=1 --");
    assert.equal(search.status, 200);
    assert.equal(search.body.success, true);
    assert.ok(Array.isArray(search.body.data));
  });

  it('escapes stored script text on the employee list', async () => {
    const departments = await agent.get('/api/v1/departments?page=1&limit=10');
    const designations = await agent.get('/api/v1/designations?department_id=2&page=1&limit=10');
    const created = await agent.post('/api/v1/employees').send({
      first_name: '<script>alert(1)</script>',
      last_name: 'Safe',
      email: `xss.${Date.now()}@ems.local`,
      phone: '9000000099',
      gender: 'Other',
      date_of_birth: '1995-05-05',
      address: '1 Test Lane',
      department_id: departments.body.data.find((row) => row.department_name === 'Engineering').id,
      designation_id: designations.body.data.find((row) => row.designation_name === 'Software Engineer').id,
      joining_date: '2026-01-15',
      salary: 45000,
      employment_status: 'Active'
    });

    assert.equal(created.status, 201);
    const list = await agent.get('/admin/employees?search=Safe');
    assert.equal(list.status, 200);
    assert.equal(list.text.includes('<script>alert(1)</script>'), false);
    assert.equal(list.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);

    await agent.delete(`/api/v1/employees/${created.body.data.id}`);
  });

  it('rejects an executable upload and an invalid employee id', async () => {
    const page = await agent.get('/admin/employees/create');
    const csrf = /name="_csrf" value="([^"]+)"/.exec(page.text)[1];
    const upload = await agent
      .post('/admin/employees')
      .field('_csrf', csrf)
      .field('first_name', 'Upload')
      .field('last_name', 'Check')
      .field('email', `upload.${Date.now()}@ems.local`)
      .field('phone', '9000000011')
      .field('gender', 'Other')
      .field('date_of_birth', '1995-05-05')
      .field('address', '1 Test Lane')
      .field('department_id', '2')
      .field('designation_id', '4')
      .field('joining_date', '2026-01-15')
      .field('salary', '45000')
      .field('employment_status', 'Active')
      .attach('profile_image', Buffer.from('MZ executable'), 'shell.exe');

    assert.notEqual(upload.status, 302);
    assert.match(upload.text, /JPG, PNG, or WEBP|could not be uploaded|real JPG/);

    const invalid = await agent.get('/api/v1/employees/abc');
    assert.equal(invalid.status, 422);
  });

  it('returns a consistent JSON error for an unknown API route', async () => {
    const response = await agent.get('/api/v1/does-not-exist');
    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.deepEqual(response.body.errors, []);
  });
});
