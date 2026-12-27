function hasSessionCookie(req) {
  const cookie = String(req.headers.cookie || '');
  return /(?:^|;\s*)ems\.sid=/.test(cookie);
}

function loginRedirect(req) {
  return hasSessionCookie(req) ? '/admin/login?expired=1' : '/admin/login';
}

function requireAuth(req, res, next) {
  if (req.session && req.session.admin) {
    res.locals.admin = req.session.admin;
    return next();
  }

  return res.redirect(loginRedirect(req));
}

function requireGuest(req, res, next) {
  if (req.session && req.session.admin) {
    return res.redirect('/admin/dashboard');
  }

  return next();
}

module.exports = {
  hasSessionCookie,
  loginRedirect,
  requireAuth,
  requireGuest
};
