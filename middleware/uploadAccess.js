function requireUploadSession(req, res, next) {
  if (req.session && req.session.admin) {
    return next();
  }

  return res.status(401).type('text').send('Authentication required');
}

module.exports = {
  requireUploadSession
};
