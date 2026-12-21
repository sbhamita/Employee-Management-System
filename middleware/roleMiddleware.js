const { requireAuth } = require('./authMiddleware');

function requireRole(...roles) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (roles.includes(req.session.admin.role)) {
        return next();
      }

      return res.status(403).render('errors/403', {
        title: 'Forbidden',
        message: 'Your account does not have access to this page.',
        admin: req.session.admin
      });
    });
  };
}

module.exports = {
  requireRole
};
