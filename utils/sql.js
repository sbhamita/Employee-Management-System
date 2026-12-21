function executor(connection) {
  if (connection) {
    return connection;
  }

  return require('../config/database').pool;
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function likeParam(value) {
  return `%${escapeLike(value)}%`;
}

module.exports = {
  executor,
  escapeLike,
  likeParam
};
