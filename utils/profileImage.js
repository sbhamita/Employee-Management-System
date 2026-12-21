const fs = require('fs');
const path = require('path');

const directory = path.resolve(__dirname, '../public/uploads/employees');

function storedPath(filename) {
  return `uploads/employees/${filename}`;
}

function absolutePath(stored) {
  if (!stored || !/^uploads\/employees\/[A-Za-z0-9._-]+$/.test(stored)) {
    return null;
  }

  const full = path.resolve(__dirname, '../public', stored);
  const relative = path.relative(directory, full);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }

  return full;
}

function removeStored(stored) {
  const full = absolutePath(stored);

  if (!full) {
    return;
  }

  fs.rmSync(full, { force: true });
}

module.exports = {
  directory,
  storedPath,
  absolutePath,
  removeStored
};
