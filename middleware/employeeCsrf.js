const crypto = require('crypto');
const AppError = require('../utils/AppError');

function tokensMatch(expected, received) {
  const left = Buffer.from(String(expected || ''));
  const right = Buffer.from(String(received || ''));

  if (left.length === 0 || left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

function verifyEmployeeCsrf(req, res, next) {
  const headerToken = typeof req.get === 'function' ? req.get('X-CSRF-Token') : '';
  const bodyToken = req.body && req.body._csrf;
  const received = headerToken || bodyToken;

  if (tokensMatch(req.session && req.session.csrfToken, received)) {
    return next();
  }

  return next(new AppError('This request expired or was sent from another page. Refresh and try again.', 403));
}

module.exports = {
  verifyEmployeeCsrf
};
