const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const directory = path.join(__dirname, '..', 'uploads', 'leaves');
fs.mkdirSync(directory, { recursive: true });

const extensions = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const mimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function looksAllowed(buffer) {
  if (buffer.length >= 4 && buffer.toString('ascii', 0, 4) === '%PDF') {
    return true;
  }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }

  return buffer.length >= 8 && buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG';
}

const upload = multer({
  storage: multer.diskStorage({
    destination: directory,
    filename(req, file, callback) {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`);
    }
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!extensions.has(extension) || !mimeTypes.has(file.mimetype)) {
      req.fileError = 'Supporting document must be a PDF, JPG, or PNG file.';
      callback(null, false);
      return;
    }

    callback(null, true);
  }
});

function uploadLeaveDocument(req, res, next) {
  upload.single('document')(req, res, (error) => {
    if (error) {
      req.fileError = error.code === 'LIMIT_FILE_SIZE'
        ? 'Supporting document must be 2 MB or smaller.'
        : 'Supporting document could not be uploaded.';
      next();
      return;
    }

    if (!req.file) {
      next();
      return;
    }

    const header = fs.readFileSync(req.file.path).subarray(0, 16);

    if (!looksAllowed(header)) {
      fs.rmSync(req.file.path, { force: true });
      req.file = undefined;
      req.fileError = 'Supporting document must be a real PDF, JPG, or PNG file.';
    } else {
      req.storedLeaveDocument = `uploads/leaves/${req.file.filename}`;
    }

    next();
  });
}

function documentDiskPath(storedPath) {
  const filename = path.basename(String(storedPath || ''));
  const resolved = path.resolve(directory, filename);
  const root = path.resolve(directory);

  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    return null;
  }

  return resolved;
}

module.exports = uploadLeaveDocument;
module.exports.documentDiskPath = documentDiskPath;
module.exports.directory = directory;
