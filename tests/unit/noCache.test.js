const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const noCache = require('../../middleware/noCache');

describe('no-cache middleware', () => {
  it('sets headers that stop authenticated pages from being stored', () => {
    const headers = {};
    const res = {
      set(values) {
        Object.assign(headers, values);
      }
    };
    let called = false;

    noCache({}, res, () => {
      called = true;
    });

    assert.equal(called, true);
    assert.equal(headers['Cache-Control'], 'no-store, no-cache, must-revalidate, private');
    assert.equal(headers.Pragma, 'no-cache');
    assert.equal(headers.Expires, '0');
    assert.equal(headers.Vary, 'Cookie');
  });
});
