const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { stub, clear } = require('../helpers/stub');

describe('auth service', () => {
  after(async () => {
    clear(['../../services/authService', '../../models/Admin']);
  });

  it('returns a public admin after a matching password', async () => {
    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash('Admin@12345', 4);
    clear(['../../services/authService', '../../models/Admin']);
    stub('../../models/Admin', {
      findByEmail: async () => ({
        id: 1,
        name: 'System Admin',
        email: 'admin@ems.local',
        password: hash,
        role: 'admin',
        failed_login_attempts: 0,
        locked_until: null
      }),
      recordFailedLogin: async () => {},
      clearFailedLogins: async () => {}
    });
    const authService = require('../../services/authService');
    const admin = await authService.authenticate('admin@ems.local', 'Admin@12345');
    assert.equal(admin.email, 'admin@ems.local');
    assert.equal(admin.password, undefined);
  });

  it('returns null for an unknown email', async () => {
    clear(['../../services/authService', '../../models/Admin']);
    stub('../../models/Admin', {
      findByEmail: async () => null,
      recordFailedLogin: async () => {},
      clearFailedLogins: async () => {}
    });
    const authService = require('../../services/authService');
    const admin = await authService.authenticate('missing@ems.local', 'Admin@12345');
    assert.equal(admin, null);
  });

  it('returns null for an incorrect password', async () => {
    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash('Admin@12345', 4);
    let recorded = false;
    clear(['../../services/authService', '../../models/Admin']);
    stub('../../models/Admin', {
      findByEmail: async () => ({
        id: 1,
        name: 'System Admin',
        email: 'admin@ems.local',
        password: hash,
        role: 'admin',
        failed_login_attempts: 0,
        locked_until: null
      }),
      recordFailedLogin: async () => {
        recorded = true;
      },
      clearFailedLogins: async () => {}
    });
    const authService = require('../../services/authService');
    const admin = await authService.authenticate('admin@ems.local', 'wrong-password');
    assert.equal(admin, null);
    assert.equal(recorded, true);
  });
});
