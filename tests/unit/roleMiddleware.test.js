const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { requireRole } = require('../../middleware/roleMiddleware');

describe('role middleware', () => {
  it('allows an admin role that the route accepts', () => {
    const req = { session: { admin: { id: 1, role: 'admin' } }, headers: {} };
    const res = { locals: {} };
    let called = false;

    requireRole('admin', 'super_admin')(req, res, () => {
      called = true;
    });

    assert.equal(called, true);
  });

  it('returns 403 when the signed-in role is not allowed', () => {
    const req = { session: { admin: { id: 1, role: 'admin' } }, headers: {} };
    const res = {
      locals: {},
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      render(view) {
        this.view = view;
      }
    };

    requireRole('super_admin')(req, res, () => {
      throw new Error('next should not run');
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.view, 'errors/403');
  });

  it('redirects a guest before checking roles', () => {
    const req = { session: {}, headers: {} };
    const res = {
      locals: {},
      redirect(url) {
        this.redirectUrl = url;
      }
    };

    requireRole('admin', 'super_admin')(req, res, () => {
      throw new Error('next should not run');
    });

    assert.equal(res.redirectUrl, '/admin/login');
  });
});
