const path = require('path');
const multer = require('multer');
const fs = require('fs');
const { BadRequestError } = require('../errors');
const {
  CHAT_ATTACHMENT_MIMES,
  CHAT_IMAGE_MIMES,
  CHAT_FILE_MAX_MB,
} = require('../constants/chatConstants');

// Ensure temp upload directory exists
const uploadDir = path.join(__dirname, '..', '..', '..', 'uploads', 'tmp');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

/**
 * Files in uploads/tmp are only needed while the request runs (handleUpload copies
 * them to S3). Remove them once the response is done, on success and on any error.
 * If the client disconnected early the handler may still be reading, so wait a minute.
 */
function removeTempFileAfterResponse(req, filePath) {
  const res = req.res;
  if (!res) return;
  res.once('close', () => {
    const remove = () => fs.unlink(filePath, (err) => {
      if (err && err.code !== 'ENOENT') {
        console.error('[UPLOAD] Temp file delete failed:', filePath, err.message);
      }
    });
    if (res.writableFinished) remove();
    else setTimeout(remove, 60 * 1000).unref();
  });
}

// Storage configuration with proper filename
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    // No client-supplied extension here: a temp file must never look like a script
    const name = 'file-' + uniqueSuffix;
    removeTempFileAfterResponse(req, path.join(uploadDir, name));
    cb(null, name);
  }
});

// File filter for images
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new BadRequestError(
      'Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed.',
      'INVALID_FILE_TYPE'
    ), false);
  }
};

// Create multer instance with all config
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
  fileFilter: fileFilter,
});

const chatImageFilter = (req, file, cb) => {
  if (CHAT_IMAGE_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new BadRequestError('Invalid image type', 'INVALID_FILE_TYPE'), false);
  }
};

const chatFileFilter = (req, file, cb) => {
  const allowed = [...CHAT_IMAGE_MIMES, ...CHAT_ATTACHMENT_MIMES];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new BadRequestError('File type not allowed for chat', 'INVALID_FILE_TYPE'), false);
  }
};

const uploadChatImage = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: chatImageFilter,
});

const uploadChatFile = multer({
  storage,
  limits: { fileSize: CHAT_FILE_MAX_MB * 1024 * 1024 },
  fileFilter: chatFileFilter,
});

// Error handler for multer
const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'File too large. Maximum size is 5MB.',
        error_code: 'FILE_TOO_LARGE'
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        message: 'Unexpected file field. Expected "photo".',
        error_code: 'UNEXPECTED_FILE'
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        message: 'Too many files.',
        error_code: 'TOO_MANY_FILES'
      });
    }
    return res.status(400).json({
      success: false,
      message: err.message,
      error_code: err.code
    });
  }
  
  // If error is from fileFilter
  if (err instanceof BadRequestError) {
    return res.status(400).json({
      success: false,
      message: err.message,
      error_code: err.errorCode || 'INVALID_FILE_TYPE'
    });
  }
  
  next(err);
};

module.exports = { 
  upload,
  uploadChatImage,
  uploadChatFile,
  handleMulterError
};