const crypto = require('crypto');

function tokensMatch(expected, received) {
  const left = Buffer.from(String(expected || ''));
  const right = Buffer.from(String(received || ''));

  if (left.length === 0 || left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

function ensureCsrfToken(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }

  res.locals.csrfToken = req.session.csrfToken;
  next();
}

function verifyCsrf(req, res, next) {
  if (tokensMatch(req.session && req.session.csrfToken, req.body && req.body._csrf)) {
    return next();
  }

  const accept = String((typeof req.get === 'function' && req.get('Accept')) || '');
  const requestedWith = typeof req.get === 'function' ? req.get('X-Requested-With') : '';
  if (accept.includes('application/json') || requestedWith === 'XMLHttpRequest') {
    return res.status(403).json({
      ok: false,
      pageError: 'This form expired or was submitted from another page. Refresh and try again.',
      errors: {}
    });
  }

  return res.status(403).render('errors/403', {
    title: 'Forbidden',
    message: 'This form expired or was submitted from another page. Go back and try again.',
    admin: req.session && req.session.admin
  });
}

function rotateCsrfToken(req) {
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

module.exports = {
  ensureCsrfToken,
  verifyCsrf,
  rotateCsrfToken
};
