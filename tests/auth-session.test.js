process.env.DB_NAME = 'employee_management_test';
require('dotenv').config();
process.env.DB_NAME = 'employee_management_test';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../app');
const { pool } = require('../config/database');

const agent = request.agent(app);

async function csrfFrom(response) {
  const match = /name="_csrf" value="([^"]+)"/.exec(response.text);
  return match ? match[1] : '';
}

describe('Authentication session', () => {
  before(async () => {
    assert.equal(process.env.DB_NAME, 'employee_management_test');
  });

  after(async () => {
    await pool.end();
  });

  it('sends no-store headers on the login page', async () => {
    const response = await request(app).get('/admin/login');
    assert.equal(response.status, 200);
    assert.match(response.headers['cache-control'], /no-store/);
    assert.equal(response.headers.pragma, 'no-cache');
  });

  it('redirects a guest away from every protected admin page', async () => {
    const paths = [
      '/admin/dashboard',
      '/admin/employees',
      '/admin/departments',
      '/admin/designations',
      '/admin/attendance',
      '/admin/leaves',
      '/admin/profile'
    ];

    for (const path of paths) {
      const response = await request(app).get(path);
      assert.equal(response.status, 302, path);
      assert.equal(response.headers.location, '/admin/login', path);
      assert.match(response.headers['cache-control'], /no-store/);
    }
  });

  it('signs in, blocks the login page, then invalidates the old session on logout', async () => {
    const loginPage = await agent.get('/admin/login');
    const login = await agent.post('/admin/login').type('form').send({
      email: 'admin@ems.local',
      password: 'Admin@12345',
      _csrf: await csrfFrom(loginPage)
    });

    assert.equal(login.status, 302);
    assert.equal(login.headers.location, '/admin/dashboard');

    const dashboard = await agent.get('/admin/dashboard');
    assert.equal(dashboard.status, 200);
    assert.match(dashboard.text, /Welcome back/);
    assert.match(dashboard.headers['cache-control'], /no-store/);

    const loginAgain = await agent.get('/admin/login');
    assert.equal(loginAgain.status, 302);
    assert.equal(loginAgain.headers.location, '/admin/dashboard');

    const cookie = login.headers['set-cookie'];
    const logoutPage = await agent.get('/admin/dashboard');
    const logout = await agent.post('/admin/logout').type('form').send({
      _csrf: await csrfFrom(logoutPage)
    });
    assert.equal(logout.status, 302);

    const afterLogout = await agent.get('/admin/dashboard');
    assert.equal(afterLogout.status, 302);
    assert.match(afterLogout.headers.location, /^\/admin\/login/);

    const reused = await request(app).get('/admin/dashboard').set('Cookie', cookie);
    assert.equal(reused.status, 302);
    assert.match(reused.headers.location, /^\/admin\/login/);
  });

  it('treats a leftover session cookie without a server session as expired', async () => {
    const response = await request(app)
      .get('/admin/employees')
      .set('Cookie', 'ems.sid=s%3Aexpired-session');

    assert.equal(response.status, 302);
    assert.equal(response.headers.location, '/admin/login?expired=1');

    const login = await request(app).get('/admin/login?expired=1');
    assert.match(login.text, /Your session has expired/);
  });
});
