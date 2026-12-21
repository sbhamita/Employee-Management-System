const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { directory, storedPath } = require('../utils/profileImage');

fs.mkdirSync(directory, { recursive: true });

const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const mimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function looksLikeImage(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }

  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG') {
    return true;
  }

  return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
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
      req.fileError = 'Profile picture must be a JPG, PNG, or WEBP image.';
      callback(null, false);
      return;
    }

    callback(null, true);
  }
});

function uploadProfile(req, res, next) {
  upload.single('profile_image')(req, res, (error) => {
    if (error) {
      req.fileError = error.code === 'LIMIT_FILE_SIZE'
        ? 'Profile picture must be 2 MB or smaller.'
        : 'Profile picture could not be uploaded.';
      next();
      return;
    }

    if (!req.file) {
      next();
      return;
    }

    const header = fs.readFileSync(req.file.path).subarray(0, 16);

    if (!looksLikeImage(header)) {
      fs.rmSync(req.file.path, { force: true });
      req.file = undefined;
      req.fileError = 'Profile picture must be a real JPG, PNG, or WEBP image.';
    }

    if (req.file) {
      req.storedProfileImage = storedPath(req.file.filename);
    }

    next();
  });
}

module.exports = uploadProfile;
