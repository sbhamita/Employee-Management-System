const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const dashboardService = require('../../services/dashboardService');

describe('dashboard service', () => {
  it('defaults the attendance range to the current month through today', () => {
    const range = dashboardService.parseRange();
    assert.match(range.from, /^\d{4}-\d{2}-01$/);
    assert.match(range.to, /^\d{4}-\d{2}-\d{2}$/);
  });

  it('rejects an inverted date range', () => {
    assert.throws(
      () => dashboardService.parseRange('2026-12-10', '2026-12-01'),
      (error) => error.statusCode === 422
    );
  });

  it('rejects a range longer than one year', () => {
    assert.throws(
      () => dashboardService.parseRange('2025-01-01', '2026-12-01'),
      (error) => error.statusCode === 422
    );
  });
});
