const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { requireApiAuth, requireApiRole } = require('../../middleware/apiAuth');

describe('API auth middleware', () => {
  it('allows a signed-in admin', () => {
    const req = { session: { admin: { id: 1, role: 'admin' } } };
    const res = { locals: {} };
    let called = false;
    requireApiAuth(req, res, () => {
      called = true;
    });
    assert.equal(called, true);
    assert.equal(res.locals.admin.id, 1);
  });

  it('returns 401 when no session is present', () => {
    let received;
    requireApiAuth({ session: {} }, {}, (error) => {
      received = error;
    });
    assert.equal(received.statusCode, 401);
  });

  it('returns 403 when the role is not allowed', () => {
    let received;
    requireApiRole('super_admin')({ session: { admin: { id: 1, role: 'admin' } } }, { locals: {} }, (error) => {
      received = error;
    });
    assert.equal(received.statusCode, 403);
  });
});
