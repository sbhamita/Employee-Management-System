function wantsJson(req) {
  const accept = String((typeof req.get === 'function' && req.get('Accept')) || '');
  const requestedWith = typeof req.get === 'function' ? req.get('X-Requested-With') : '';
  return accept.includes('application/json') || requestedWith === 'XMLHttpRequest';
}

function fromModal(req) {
  return String((req.body && req.body.from_modal) || req.query.from_modal || '') === '1';
}

function fieldErrors(result) {
  const errors = {};

  result.array().forEach((error) => {
    if (!errors[error.path]) {
      errors[error.path] = error.msg;
    }
  });

  return errors;
}

function jsonError(res, status, { errors = {}, pageError = '', values = {} } = {}) {
  return res.status(status).json({
    ok: false,
    errors,
    pageError,
    values
  });
}

function jsonOk(req, res, { message, redirect, record = null }) {
  if (message) {
    req.session.flash = { type: 'success', message };
  }

  return req.session.save(() => {
    res.json({
      ok: true,
      message: message || '',
      redirect: redirect || '',
      record
    });
  });
}

function jsonMissing(res, message) {
  return res.status(404).json({
    ok: false,
    pageError: message,
    errors: {}
  });
}

module.exports = {
  wantsJson,
  fromModal,
  fieldErrors,
  jsonError,
  jsonOk,
  jsonMissing
};
