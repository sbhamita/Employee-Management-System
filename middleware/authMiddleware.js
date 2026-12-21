function requireAuth(req, res, next) {
  if (req.session && req.session.admin) {
    res.locals.admin = req.session.admin;
    return next();
  }

  return res.redirect('/admin/login');
}

function requireGuest(req, res, next) {
  if (req.session && req.session.admin) {
    return res.redirect('/admin/dashboard');
  }

  return next();
}

module.exports = {
  requireAuth,
  requireGuest
};
