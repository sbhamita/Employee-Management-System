const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ensureCsrfToken, verifyCsrf, rotateCsrfToken } = require('../../middleware/csrf');

describe('CSRF middleware', () => {
  it('creates a token when the session does not have one', () => {
    const req = { session: {} };
    const res = { locals: {} };
    let called = false;

    ensureCsrfToken(req, res, () => {
      called = true;
    });

    assert.equal(called, true);
    assert.equal(typeof req.session.csrfToken, 'string');
    assert.equal(req.session.csrfToken.length, 64);
    assert.equal(res.locals.csrfToken, req.session.csrfToken);
  });

  it('accepts a matching form token', () => {
    const req = { session: { csrfToken: 'abc123' }, body: { _csrf: 'abc123' } };
    let called = false;

    verifyCsrf(req, {}, () => {
      called = true;
    });

    assert.equal(called, true);
  });

  it('rejects a missing or different token', () => {
    const req = { session: { csrfToken: 'abc123', admin: { id: 1 } }, body: { _csrf: 'nope' } };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      render(view, data) {
        this.view = view;
        this.data = data;
      }
    };

    verifyCsrf(req, res, () => {
      throw new Error('next should not run');
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.view, 'errors/403');
  });

  it('rotates the session token', () => {
    const req = { session: { csrfToken: 'old-token-value-old-token-value-old-token-value-old-tok' } };
    const next = rotateCsrfToken(req);
    assert.notEqual(next, 'old-token-value-old-token-value-old-token-value-old-tok');
    assert.equal(req.session.csrfToken, next);
  });
});
