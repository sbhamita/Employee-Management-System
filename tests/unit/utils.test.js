const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { leaveDays, balanceBucket, isUnpaid } = require('../../utils/leave');
const { isRealDate, isLate, timeError, roundPercent } = require('../../utils/attendance');
const { passwordProblems } = require('../../utils/passwordPolicy');
const { listOptions, pageMeta } = require('../../utils/pagination');
const { loginNotice } = require('../../controllers/authController');

describe('business utilities', () => {
  it('counts inclusive leave days', () => {
    assert.equal(leaveDays('2026-01-11', '2026-01-12'), 2);
    assert.equal(leaveDays('2026-01-11', '2026-01-11'), 1);
  });

  it('maps leave types onto balance buckets', () => {
    assert.equal(balanceBucket('Annual'), 'Earned Leave');
    assert.equal(balanceBucket('Sick'), 'Sick Leave');
    assert.equal(balanceBucket('Casual Leave'), 'Casual Leave');
    assert.equal(isUnpaid('Unpaid Leave'), true);
    assert.equal(balanceBucket('Other'), null);
  });

  it('rejects impossible dates and late check-in rules', () => {
    assert.equal(isRealDate('2026-02-29'), false);
    assert.equal(isRealDate('2026-02-28'), true);
    assert.equal(isLate('09:31:00', 'Present'), true);
    assert.equal(isLate('09:30:00', 'Present'), false);
    assert.equal(timeError('Present', '09:00:00', '08:00:00'), 'Check-out cannot be earlier than check-in.');
  });

  it('rounds attendance percentages', () => {
    assert.equal(roundPercent(1, 3), 33.3);
    assert.equal(roundPercent(0, 0), null);
  });

  it('enforces the admin password policy', () => {
    assert.equal(passwordProblems('Admin@12345').length, 0);
    assert.ok(passwordProblems('short').length > 0);
  });

  it('builds pagination options and metadata', () => {
    const options = listOptions({ page: '2', limit: '10', order: 'asc' }, 'id');
    assert.equal(options.offset, 10);
    assert.equal(options.order, 'ASC');
    assert.deepEqual(pageMeta({ page: 2, limit: 10, total: 21 }).hasNextPage, true);
  });

  it('returns the session-expired and logout notices', () => {
    assert.equal(loginNotice({ query: { expired: '1' } }), 'Your session has expired. Please sign in again.');
    assert.equal(loginNotice({ query: { loggedOut: '1' } }), 'You have been signed out.');
    assert.equal(loginNotice({ query: {} }), '');
  });

  after(async () => {
    const { pool } = require('../../config/database');
    await pool.end();
  });
});
