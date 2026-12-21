const bcrypt = require('bcrypt');
const AppError = require('../utils/AppError');
const Admin = require('../models/Admin');
const { assertStrongPassword } = require('../utils/passwordPolicy');
const logger = require('../utils/logger');

const ROLES = ['admin', 'super_admin'];
const LOCK_AFTER = Number(process.env.LOGIN_LOCK_AFTER) || 5;
const LOCK_MINUTES = Number(process.env.LOGIN_LOCK_MINUTES) || 15;
let dummyHash;

function saltRounds() {
  const configured = Number(process.env.BCRYPT_SALT_ROUNDS) || 12;
  return Math.min(Math.max(configured, 10), 15);
}

function timingHash() {
  if (!dummyHash) {
    dummyHash = bcrypt.hashSync('timing-equalizer', saltRounds());
  }

  return dummyHash;
}

function publicAdmin(admin) {
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role
  };
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isLocked(admin) {
  return Boolean(admin && admin.locked_until && new Date(admin.locked_until).getTime() > Date.now());
}

async function authenticate(email, password) {
  const admin = await Admin.findByEmail(email);
  let matches = false;

  try {
    matches = await bcrypt.compare(password, admin ? admin.password : timingHash());
  } catch (error) {
    matches = false;
  }

  if (admin && isLocked(admin)) {
    logger.warn('Locked admin login rejected', { adminId: admin.id });
    await delay(400);
    return null;
  }

  if (!admin || !matches) {
    if (admin) {
      const attempts = Number(admin.failed_login_attempts || 0) + 1;
      const lockedUntil = attempts >= LOCK_AFTER
        ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
        : null;
      await Admin.recordFailedLogin(admin.id, attempts, lockedUntil);
      await delay(Math.min(attempts * 150, 1200));
      logger.warn('Admin login failed', { adminId: admin.id, attempts });
    } else {
      logger.warn('Admin login failed for an unknown account');
    }

    return null;
  }

  if (Number(admin.failed_login_attempts || 0) > 0 || admin.locked_until) {
    await Admin.clearFailedLogins(admin.id);
  }

  return publicAdmin(admin);
}

async function createAdmin({ name, email, password, role }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedName = String(name || '').trim();
  const normalizedRole = String(role || 'super_admin').trim();
  const plainPassword = String(password || '');

  if (!ROLES.includes(normalizedRole)) {
    throw new AppError('Role must be admin or super_admin', 422);
  }

  if (!normalizedName) {
    throw new AppError('Name is required', 422);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AppError('A valid email address is required', 422);
  }

  try {
    assertStrongPassword(plainPassword);
  } catch (error) {
    throw new AppError(error.message, 422);
  }

  const existing = await Admin.findByEmail(normalizedEmail);

  if (existing) {
    const error = new AppError('An admin with this email already exists. The password was not changed.', 409);
    error.code = 'ADMIN_EXISTS';
    throw error;
  }

  const passwordHash = await bcrypt.hash(plainPassword, saltRounds());
  const id = await Admin.create({
    name: normalizedName,
    email: normalizedEmail,
    passwordHash,
    role: normalizedRole
  });

  return Admin.findPublicById(id);
}

module.exports = {
  ROLES,
  authenticate,
  createAdmin,
  saltRounds
};
