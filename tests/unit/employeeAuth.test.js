const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { requireEmployeeAuth } = require('../../middleware/employeeAuth');

describe('employee auth middleware', () => {
  it('returns 401 when no employee session is present', async () => {
    let received;
    await requireEmployeeAuth({ session: {} }, { locals: {} }, (error) => {
      received = error;
    });
    assert.equal(received.statusCode, 401);
  });

  it('returns 403 when an admin session tries to use employee APIs', async () => {
    let received;
    await requireEmployeeAuth(
      { session: { admin: { id: 1 }, employee: { id: 2 } } },
      { locals: {} },
      (error) => {
        received = error;
      }
    );
    assert.equal(received.statusCode, 403);
  });
});
