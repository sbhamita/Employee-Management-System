const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { requireAuth, requireGuest, loginRedirect } = require('../../middleware/authMiddleware');

function mockRes() {
  return {
    locals: {},
    redirectUrl: null,
    redirect(url) {
      this.redirectUrl = url;
      return this;
    }
  };
}

describe('auth middleware', () => {
  it('allows a request that already has an admin session', () => {
    const req = { session: { admin: { id: 1, role: 'admin' } }, headers: {} };
    const res = mockRes();
    let called = false;

    requireAuth(req, res, () => {
      called = true;
    });

    assert.equal(called, true);
    assert.equal(res.locals.admin.id, 1);
  });

  it('redirects a guest with no cookie to the login page', () => {
    const req = { session: {}, headers: {} };
    const res = mockRes();

    requireAuth(req, res, () => {
      throw new Error('next should not run');
    });

    assert.equal(res.redirectUrl, '/admin/login');
  });

  it('redirects an expired session cookie to the login page with a notice', () => {
    const req = { session: {}, headers: { cookie: 'ems.sid=stale' } };
    const res = mockRes();

    requireAuth(req, res, () => {
      throw new Error('next should not run');
    });

    assert.equal(loginRedirect(req), '/admin/login?expired=1');
    assert.equal(res.redirectUrl, '/admin/login?expired=1');
  });

  it('keeps a guest on the login page', () => {
    const req = { session: {}, headers: {} };
    const res = mockRes();
    let called = false;

    requireGuest(req, res, () => {
      called = true;
    });

    assert.equal(called, true);
  });

  it('sends a signed-in admin away from the login page', () => {
    const req = { session: { admin: { id: 1 } }, headers: {} };
    const res = mockRes();

    requireGuest(req, res, () => {
      throw new Error('next should not run');
    });

    assert.equal(res.redirectUrl, '/admin/dashboard');
  });
});
