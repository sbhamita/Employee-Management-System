function success(res, { statusCode = 200, message, data, meta } = {}) {
  const body = {
    success: true,
    message
  };

  if (data !== undefined) {
    body.data = data;
  }

  if (meta !== undefined) {
    body.meta = meta;
  }

  return res.status(statusCode).json(body);
}

module.exports = {
  success
};
