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

describe('Admin HTML forms', () => {
  before(async () => {
    assert.equal(process.env.DB_NAME, 'employee_management_test');
    const loginPage = await agent.get('/admin/login');
    const login = await agent.post('/admin/login').type('form').send({
      email: 'admin@ems.local',
      password: 'Admin@12345',
      _csrf: await csrfFrom(loginPage)
    });
    assert.equal(login.status, 302);
  });

  after(async () => {
    await pool.end();
  });

  it('renders the main admin pages for a signed-in admin', async () => {
    const paths = [
      '/admin/dashboard',
      '/admin/employees',
      '/admin/employees/registrations',
      '/admin/employees/create',
      '/admin/departments',
      '/admin/departments/create',
      '/admin/designations',
      '/admin/designations/create',
      '/admin/attendance',
      '/admin/attendance/mark',
      '/admin/attendance/records',
      '/admin/attendance/calendar',
      '/admin/attendance/reports',
      '/admin/leaves',
      '/admin/leaves/create',
      '/admin/leaves/requests',
      '/admin/leaves/balances',
      '/admin/leaves/calendar',
      '/admin/leaves/reports',
      '/admin/profile'
    ];

    for (const path of paths) {
      const response = await agent.get(path);
      assert.equal(response.status, 200, path);
      assert.match(response.headers['cache-control'], /no-store/);
    }
  });

  it('rejects an invalid employee create and keeps the submitted values', async () => {
    const page = await agent.get('/admin/employees/create');
    const response = await agent.post('/admin/employees').type('form').send({
      _csrf: await csrfFrom(page),
      first_name: '',
      last_name: 'Html',
      email: 'not-an-email',
      phone: '12',
      gender: 'Female',
      date_of_birth: '1990-01-01',
      address: '1 Test Lane',
      department_id: 2,
      designation_id: 4,
      joining_date: '2026-01-01',
      salary: 1000,
      employment_status: 'Active'
    });

    assert.equal(response.status, 422);
    assert.match(response.text, /First name is required|A valid email address is required|Phone must/);
    assert.match(response.text, /Html/);
  });

  it('rejects a duplicate department name on the admin form', async () => {
    const page = await agent.get('/admin/departments/create');
    const response = await agent.post('/admin/departments').type('form').send({
      _csrf: await csrfFrom(page),
      department_name: 'Engineering',
      description: 'Duplicate',
      status: 'Active'
    });

    assert.equal(response.status, 422);
    assert.match(response.text, /already exists/);
  });

  it('rejects an invalid leave application and keeps the reason', async () => {
    const page = await agent.get('/admin/leaves/create');
    const response = await agent.post('/admin/leaves').type('form').send({
      _csrf: await csrfFrom(page),
      employee_id: 1,
      leave_type: 'Casual Leave',
      start_date: '2026-12-20',
      end_date: '2026-12-19',
      reason: 'Keep this reason'
    });

    assert.equal(response.status, 422);
    assert.match(response.text, /Keep this reason/);
  });

  it('creates, updates, and deletes a department through the admin forms', async () => {
    const stamp = Date.now();
    const createPage = await agent.get('/admin/departments/create');
    const created = await agent.post('/admin/departments').type('form').send({
      _csrf: await csrfFrom(createPage),
      department_name: `HTML Dept ${stamp}`,
      description: 'Created from the admin form',
      status: 'Active'
    });
    assert.equal(created.status, 302);
    const id = created.headers.location.split('/').pop();

    const editPage = await agent.get(`/admin/departments/${id}/edit`);
    const updated = await agent.post(`/admin/departments/${id}/update`).type('form').send({
      _csrf: await csrfFrom(editPage),
      department_name: `HTML Dept ${stamp}`,
      description: 'Updated from the admin form',
      status: 'Active'
    });
    assert.equal(updated.status, 302);

    const details = await agent.get(`/admin/departments/${id}`);
    assert.equal(details.status, 200);
    assert.match(details.text, /Updated from the admin form/);

    const deleted = await agent.post(`/admin/departments/${id}/delete`).type('form').send({
      _csrf: await csrfFrom(details)
    });
    assert.equal(deleted.status, 302);
    assert.equal(deleted.headers.location, '/admin/departments');
  });

  it('creates, updates, and deletes a designation and an employee through the admin forms', async () => {
    const stamp = Date.now();
    const designationPage = await agent.get('/admin/designations/create');
    const createdDesignation = await agent.post('/admin/designations').type('form').send({
      _csrf: await csrfFrom(designationPage),
      designation_name: `HTML Role ${stamp}`,
      department_id: 2,
      description: 'Created from the admin form'
    });
    assert.equal(createdDesignation.status, 302);
    const designationId = createdDesignation.headers.location.split('/').pop();

    const editDesignation = await agent.get(`/admin/designations/${designationId}/edit`);
    const updatedDesignation = await agent.post(`/admin/designations/${designationId}/update`).type('form').send({
      _csrf: await csrfFrom(editDesignation),
      designation_name: `HTML Role ${stamp}`,
      department_id: 2,
      description: 'Updated from the admin form'
    });
    assert.equal(updatedDesignation.status, 302);

    const employeePage = await agent.get('/admin/employees/create');
    const createdEmployee = await agent.post('/admin/employees').type('form').send({
      _csrf: await csrfFrom(employeePage),
      first_name: 'Html',
      last_name: 'Employee',
      email: `html.employee.${stamp}@ems.local`,
      phone: '9000000099',
      gender: 'Female',
      date_of_birth: '1993-04-04',
      address: '9 Test Lane',
      department_id: 2,
      designation_id: designationId,
      joining_date: '2026-03-01',
      salary: 45000,
      employment_status: 'Active'
    });
    assert.equal(createdEmployee.status, 302);
    const employeeId = createdEmployee.headers.location.split('/').pop();

    const editEmployee = await agent.get(`/admin/employees/${employeeId}/edit`);
    const updatedEmployee = await agent.post(`/admin/employees/${employeeId}/update`).type('form').send({
      _csrf: await csrfFrom(editEmployee),
      first_name: 'Html',
      last_name: 'Employee',
      email: `html.employee.${stamp}@ems.local`,
      phone: '9000000099',
      gender: 'Female',
      date_of_birth: '1993-04-04',
      address: '9 Test Lane',
      department_id: 2,
      designation_id: designationId,
      joining_date: '2026-03-01',
      salary: 47000,
      employment_status: 'Active'
    });
    assert.equal(updatedEmployee.status, 302);

    const details = await agent.get(`/admin/employees/${employeeId}`);
    assert.equal(details.status, 200);
    assert.match(details.text, /47000|47,000/);

    const deletedEmployee = await agent.post(`/admin/employees/${employeeId}/delete`).type('form').send({
      _csrf: await csrfFrom(details)
    });
    assert.equal(deletedEmployee.status, 302);
    assert.equal(deletedEmployee.headers.location, '/admin/employees');

    const designationDetails = await agent.get(`/admin/designations/${designationId}`);
    const deletedDesignation = await agent.post(`/admin/designations/${designationId}/delete`).type('form').send({
      _csrf: await csrfFrom(designationDetails)
    });
    assert.equal(deletedDesignation.status, 302);
    assert.equal(deletedDesignation.headers.location, '/admin/designations');
  });

  it('creates a leave request and approves it through the admin forms', async () => {
    const createPage = await agent.get('/admin/leaves/create');
    const created = await agent.post('/admin/leaves').type('form').send({
      _csrf: await csrfFrom(createPage),
      employee_id: 1,
      leave_type: 'Casual Leave',
      start_date: '2027-04-06',
      end_date: '2027-04-06',
      reason: 'HTML leave request'
    });
    assert.equal(created.status, 302);
    const leaveId = created.headers.location.split('/').pop();

    const details = await agent.get(`/admin/leaves/${leaveId}`);
    const approved = await agent.post(`/admin/leaves/${leaveId}/approve`).type('form').send({
      _csrf: await csrfFrom(details),
      admin_remarks: 'Approved in the HTML test'
    });
    assert.equal(approved.status, 302);

    const reviewed = await agent.get(`/admin/leaves/${leaveId}`);
    assert.equal(reviewed.status, 200);
    assert.match(reviewed.text, /Approved/);
  });

  it('opens employee details, reports, calendars, and CSV exports', async () => {
    const employee = await agent.get('/admin/employees/1');
    assert.equal(employee.status, 200);
    const edit = await agent.get('/admin/employees/1/edit');
    assert.equal(edit.status, 200);
    const history = await agent.get('/admin/employees/1/attendance');
    assert.equal(history.status, 200);
    const leaves = await agent.get('/admin/employees/1/leaves');
    assert.equal(leaves.status, 200);

    const attendanceReport = await agent.get('/admin/attendance/reports?type=daily&date=2026-12-01');
    assert.equal(attendanceReport.status, 200);
    const attendanceCsv = await agent.get('/admin/attendance/reports/export?type=daily&date=2026-12-01');
    assert.equal(attendanceCsv.status, 200);
    assert.match(attendanceCsv.headers['content-type'], /csv/);

    const leaveReport = await agent.get('/admin/leaves/reports?type=monthly&month=2026-12');
    assert.equal(leaveReport.status, 200);
    const leaveCsv = await agent.get('/admin/leaves/reports/export?type=monthly&month=2026-12');
    assert.equal(leaveCsv.status, 200);
    assert.match(leaveCsv.headers['content-type'], /csv/);
  });

  it('rejects an attendance update when check-out is earlier than check-in', async () => {
    const records = await agent.get('/admin/attendance/records?limit=1');
    const match = /data-record-id="(\d+)"/.exec(records.text) || /\/admin\/attendance\/(\d+)\/edit/.exec(records.text);
    assert.ok(match, 'expected a seeded attendance row');
    const edit = await agent.get(`/admin/attendance/${match[1]}/edit`);
    const response = await agent.post(`/admin/attendance/${match[1]}/update`).type('form').send({
      _csrf: await csrfFrom(edit),
      status: 'Present',
      check_in: '09:00',
      check_out: '08:00',
      remarks: ''
    });

    assert.equal(response.status, 422);
    assert.match(response.text, /Check-out cannot be earlier than check-in/);
  });

  it('marks attendance for a selected employee through the admin form', async () => {
    const page = await agent.get('/admin/attendance/mark?date=2026-12-11');
    const response = await agent.post('/admin/attendance/mark').type('form').send({
      _csrf: await csrfFrom(page),
      attendance_date: '2026-12-11',
      'entries[e1][mark]': '1',
      'entries[e1][status]': 'Present',
      'entries[e1][check_in]': '09:00',
      'entries[e1][check_out]': '18:00',
      'entries[e1][remarks]': 'HTML mark'
    });

    assert.equal(response.status, 302);
    assert.match(response.headers.location, /\/admin\/attendance\?date=2026-12-11/);

    const dashboard = await agent.get('/admin/attendance?date=2026-12-11');
    assert.equal(dashboard.status, 200);
    assert.match(dashboard.text, /Priya Sharma/);
  });

  it('rejects a pending leave request through the admin form', async () => {
    const createPage = await agent.get('/admin/leaves/create');
    const created = await agent.post('/admin/leaves').type('form').send({
      _csrf: await csrfFrom(createPage),
      employee_id: 4,
      leave_type: 'Casual Leave',
      start_date: '2027-06-08',
      end_date: '2027-06-08',
      reason: 'HTML reject request'
    });
    assert.equal(created.status, 302);
    const leaveId = created.headers.location.split('/').pop();
    const details = await agent.get(`/admin/leaves/${leaveId}`);
    const rejected = await agent.post(`/admin/leaves/${leaveId}/reject`).type('form').send({
      _csrf: await csrfFrom(details),
      admin_remarks: 'Rejected in the HTML test'
    });
    assert.equal(rejected.status, 302);

    const reviewed = await agent.get(`/admin/leaves/${leaveId}`);
    assert.equal(reviewed.status, 200);
    assert.match(reviewed.text, /Rejected/);
  });
});
