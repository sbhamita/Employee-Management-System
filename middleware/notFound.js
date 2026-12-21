function notFound(req, res) {
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(404).json({
      success: false,
      message: 'Route not found',
      errors: []
    });
  }

  return res.status(404).render('errors/404', {
    title: 'Page not found'
  });
}

module.exports = notFound;
