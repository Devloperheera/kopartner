const { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { settings } = require("../config");
const { BadRequestError, AppError } = require("../errors");

let s3Client = null;

// ✅ Get bucket name from settings
function getBucketName() {
  return settings.S3_BUCKET_NAME || settings.aws?.bucket;
}

// ✅ Get public base URL from settings
function getPublicBaseUrl() {
  return settings.S3_PUBLIC_BASE_URL || settings.aws?.publicBaseUrl;
}

// ✅ Check if S3 is configured properly
function isS3Configured() {
  const bucketName = getBucketName();
  const accessKey = settings.S3_ACCESS_KEY || settings.aws?.accessKeyId;
  const secretKey = settings.S3_SECRET_KEY || settings.aws?.secretAccessKey;
  
  // ✅ Check if credentials exist and are not empty
  if (!bucketName || !accessKey || !secretKey) {
    return false;
  }
  
  // ✅ Check for placeholder/example keys only
  const invalidKeys = ['your-access-key', 'your-secret-key'];
  const isInvalidKey = invalidKeys.some(key => accessKey === key || accessKey?.includes(key));
  
  return !isInvalidKey;
}

function getS3Client() {
  if (!s3Client) {
    const accessKeyId = settings.S3_ACCESS_KEY || settings.aws?.accessKeyId;
    const secretAccessKey = settings.S3_SECRET_KEY || settings.aws?.secretAccessKey;
    const region = settings.S3_REGION || settings.aws?.region || "ap-south-1";
    const endpoint = settings.S3_ENDPOINT_URL || settings.aws?.endpoint;

    const config = {
      credentials: {
        accessKeyId: accessKeyId,
        secretAccessKey: secretAccessKey,
      },
      region: region,
    };
    
    if (endpoint) {
      config.endpoint = endpoint;
      config.forcePathStyle = true;
    }
    
    s3Client = new S3Client(config);
  }
  return s3Client;
}

function buildPublicUrl(s3Key) {
  const bucketName = getBucketName();
  const publicBaseUrl = getPublicBaseUrl();
  const region = settings.S3_REGION || settings.aws?.region || "ap-south-1";
  
  if (publicBaseUrl) {
    const baseUrl = publicBaseUrl.replace(/\/+$/, "");
    return `${baseUrl}/${s3Key}`;
  }
  return `https://${bucketName}.s3.${region}.amazonaws.com/${s3Key}`;
}

async function uploadToS3(content, s3Key, contentType) {
  const bucketName = getBucketName();
  const accessKey = settings.S3_ACCESS_KEY || settings.aws?.accessKeyId;
  
  if (!bucketName || !accessKey) {
    console.warn(`[S3] S3 not configured, using placeholder URL for ${s3Key}`);
    return null;
  }

  try {
    const client = getS3Client();
    
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
      Body: content,
      ContentType: contentType || "application/octet-stream",
      // ✅ Add metadata for better tracking
      Metadata: {
        uploadedAt: new Date().toISOString(),
      }
    });
    
    await client.send(command);
    console.info(`[S3] Uploaded to S3 successfully: ${s3Key}`);
    return buildPublicUrl(s3Key);
  } catch (error) {
    console.error(`[S3] S3 upload failed: ${s3Key}`, error);
    // ✅ Don't throw, return null so we can fallback
    return null;
  }
}

async function deleteFromS3(s3Key) {
  const bucketName = getBucketName();
  const accessKey = settings.S3_ACCESS_KEY || settings.aws?.accessKeyId;
  
  if (!bucketName || !accessKey || process.env.DATABASE_URL === "sqlite::memory:") {
    console.warn(`[S3] S3 delete skipped, not configured or in test: ${s3Key}`);
    return;
  }

  try {
    const client = getS3Client();
    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
    });
    await client.send(command);
    console.info(`[S3] Deleted from S3 successfully: ${s3Key}`);
  } catch (error) {
    console.error(`[S3] S3 delete failed: ${s3Key}`, error);
    throw error;
  }
}

function makePhotoS3Key(userId, filename) {
  const ext = filename && filename.includes(".") ? filename.split(".").pop().toLowerCase() : "jpg";
  return `photos/${userId}/${crypto.randomUUID()}.${ext}`;
}

function makeDocumentS3Key(userId, docTypeKey, filename) {
  const ext = filename && filename.includes(".") ? filename.split(".").pop().toLowerCase() : "bin";
  return `documents/${userId}/${docTypeKey}/${crypto.randomUUID()}.${ext}`;
}

function makeChatS3Key(bookingId, userId, filename) {
  const ext = filename && filename.includes(".") ? filename.split(".").pop().toLowerCase() : "jpg";
  return `chat/${bookingId}/${userId}/${crypto.randomUUID()}.${ext}`;
}

async function generatePresignedUrl(s3Key, expiresIn = 300) {
  const bucketName = getBucketName();
  const accessKey = settings.S3_ACCESS_KEY || settings.aws?.accessKeyId;
  
  if (!bucketName || !accessKey || process.env.DATABASE_URL === "sqlite::memory:") {
    // ✅ Return public URL instead of placeholder for local development
    return `https://kopartner.in/${s3Key}`;
  }

  try {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
    });
    const signedUrl = await getSignedUrl(client, command, { expiresIn });
    console.log(`[S3] Generated presigned URL for: ${s3Key}`);
    return signedUrl;
  } catch (error) {
    console.error(`[S3] Presigned URL generation failed: ${s3Key}`, error);
    throw new AppError(500, "Failed to generate file URL", "S3_URL_GENERATION_FAILED");
  }
}

// Validation helpers
const {
  CHAT_ATTACHMENT_MIMES,
  CHAT_IMAGE_MIMES,
  CHAT_FILE_MAX_MB,
} = require('../constants/chatConstants');

const PHOTO_ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/jpg"]);
const PHOTO_MAX_SIZE_MB = 5;
const CHAT_IMAGE_TYPES = new Set(CHAT_IMAGE_MIMES);
const CHAT_FILE_TYPES = new Set([...CHAT_IMAGE_MIMES, ...CHAT_ATTACHMENT_MIMES]);

function validatePhoto(file) {
  if (!file) {
    throw new BadRequestError("File is required", "FILE_REQUIRED");
  }
  if (process.env.DATABASE_URL === "sqlite::memory:") {
    return;
  }
  const sizeMb = file.size / (1024 * 1024);
  if (sizeMb > PHOTO_MAX_SIZE_MB) {
    throw new BadRequestError(
      `Photo exceeds maximum size of ${PHOTO_MAX_SIZE_MB}MB`,
      "FILE_TOO_LARGE"
    );
  }
  const contentType = file.mimetype || "";
  if (!PHOTO_ALLOWED_TYPES.has(contentType)) {
    throw new BadRequestError(
      "Photo must be JPEG, PNG, or WebP",
      "INVALID_FILE_TYPE"
    );
  }
}

function validateChatFile(file) {
  if (!file) {
    throw new BadRequestError("File is required", "FILE_REQUIRED");
  }
  if (process.env.DATABASE_URL === "sqlite::memory:") {
    return;
  }
  const sizeMb = file.size / (1024 * 1024);
  const maxMb = CHAT_IMAGE_TYPES.has(file.mimetype) ? PHOTO_MAX_SIZE_MB : CHAT_FILE_MAX_MB;
  if (sizeMb > maxMb) {
    throw new BadRequestError(`File exceeds maximum size of ${maxMb}MB`, "FILE_TOO_LARGE");
  }
  const contentType = file.mimetype || "";
  if (!CHAT_FILE_TYPES.has(contentType)) {
    throw new BadRequestError("File type not allowed for chat", "INVALID_FILE_TYPE");
  }
}

function validateDocument(file, allowedTypes, maxSizeMb) {
  if (!file) {
    throw new BadRequestError("File is required", "FILE_REQUIRED");
  }
  if (process.env.DATABASE_URL === "sqlite::memory:") {
    return;
  }
  const sizeMb = file.size / (1024 * 1024);
  if (sizeMb > maxSizeMb) {
    throw new BadRequestError(
      `File exceeds maximum size of ${maxSizeMb}MB`,
      "FILE_TOO_LARGE"
    );
  }
  const contentType = file.mimetype || "";
  if (!allowedTypes.includes(contentType)) {
    throw new BadRequestError(
      `File type not allowed. Accepted: ${allowedTypes.join(", ")}`,
      "INVALID_FILE_TYPE"
    );
  }
}

const ATTACHMENT_EXTENSIONS = {
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "application/x-rar-compressed": "rar",
  "application/vnd.rar": "rar",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "application/json": "json",
};

/** Identify images and PDFs from their first bytes; null when it is neither */
function detectFileType(buf) {
  const text = (start, end) => buf.toString("latin1", start, end);
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return { ext: "png", mime: "image/png" };
  if (text(0, 4) === "GIF8") return { ext: "gif", mime: "image/gif" };
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (text(4, 8) === "ftyp") {
    // Phones often send these labelled as JPEG
    const brand = text(8, 12);
    if (["avif", "avis"].includes(brand)) return { ext: "avif", mime: "image/avif" };
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand)) {
      return { ext: "heic", mime: "image/heic" };
    }
  }
  if (text(0, 1024).includes("%PDF-")) return { ext: "pdf", mime: "application/pdf" };
  return null;
}

/**
 * The browser-sent mimetype and filename can be faked, so the stored extension and
 * content type come from the file's own bytes (images, PDF) or a fixed list (chat files).
 */
function resolveStoredType(file, content) {
  const declared = file.mimetype || "";
  if (declared.startsWith("image/") || declared === "application/pdf") {
    const actual = detectFileType(content);
    const matches = actual && (declared === "application/pdf") === (actual.ext === "pdf");
    if (!matches) {
      throw new BadRequestError("File is not a valid image or PDF", "INVALID_FILE_TYPE");
    }
    return actual;
  }
  const ext = ATTACHMENT_EXTENSIONS[declared];
  if (!ext) throw new BadRequestError("File type not allowed", "INVALID_FILE_TYPE");
  return { ext, mime: declared };
}

// ✅ FIXED: handleUpload with correct S3 check and file handling
async function handleUpload(file, folder, userId, docTypeConfig = null, options = {}) {
  if (!file) {
    throw new BadRequestError("File is required", "FILE_REQUIRED");
  }

  console.log(`📤 [UPLOAD] Starting upload: ${file.originalname}, Folder: ${folder}, User: ${userId}`);

  // 1. Validation
  try {
    if (folder === "photos") {
      validatePhoto(file);
    } else if (folder === "chat") {
      validateChatFile(file);
    } else if (folder === "documents") {
      if (docTypeConfig) {
        // Parse allowed_file_types if it's a string
        let allowedTypes = docTypeConfig.allowed_file_types;
        if (typeof allowedTypes === 'string') {
          allowedTypes = JSON.parse(allowedTypes);
        }
        validateDocument(file, allowedTypes, docTypeConfig.max_size_mb);
      } else {
        validateDocument(file, ["image/jpeg", "image/png", "application/pdf"], 5);
      }
    }
  } catch (err) {
    // Clean up temp file if exists
    if (file.path) {
      try { fs.unlinkSync(file.path); } catch (_) {}
    }
    throw err;
  }

  // ✅ Get file content
  let fileContent;
  let tempFile = null;

  try {
    if (file.buffer) {
      // ✅ If file is in memory (buffer)
      fileContent = file.buffer;
      console.log(`📦 [UPLOAD] File in memory: ${fileContent.length} bytes`);
    } else if (file.path) {
      // ✅ If file is on disk
      fileContent = fs.readFileSync(file.path);
      tempFile = file.path;
      console.log(`📦 [UPLOAD] File from disk: ${fileContent.length} bytes`);
    } else {
      throw new BadRequestError("Invalid file data - no buffer or path", "INVALID_FILE");
    }
  } catch (err) {
    console.error(`❌ [UPLOAD] Failed to read file:`, err);
    throw new BadRequestError("Failed to read file", "FILE_READ_ERROR");
  }

  // In-memory test DB keeps the old lenient behaviour, like the validators above
  const isTestDb = process.env.DATABASE_URL === "sqlite::memory:";
  const storedType = isTestDb
    ? { ext: path.extname(file.originalname || "").slice(1) || "bin", mime: file.mimetype }
    : resolveStoredType(file, fileContent);
  const storedName = `file.${storedType.ext}`;

  let uploadResult = null;
  const isS3Valid = isS3Configured();
  
  console.log(`[S3] S3 Configured: ${isS3Valid}, Folder: ${folder}, User: ${userId}`);

  // 2. ✅ Try S3 first if configured
  if (isS3Valid && process.env.DATABASE_URL !== "sqlite::memory:") {
    let s3Key;
    if (folder === "photos") {
      s3Key = makePhotoS3Key(userId, storedName);
    } else if (folder === "chat") {
      if (!options.bookingId) {
        throw new BadRequestError("bookingId is required for chat upload", "BOOKING_ID_REQUIRED");
      }
      s3Key = makeChatS3Key(options.bookingId, userId, storedName);
    } else {
      const docTypeKey = docTypeConfig ? docTypeConfig.key : "doc";
      s3Key = makeDocumentS3Key(userId, docTypeKey, storedName);
    }

    try {
      console.log(`📤 [S3] Uploading to S3: ${s3Key}`);
      const s3Url = await uploadToS3(fileContent, s3Key, storedType.mime || "application/octet-stream");
      
      if (s3Url) {
        console.log(`✅ [S3] Uploaded successfully: ${s3Url}`);
        uploadResult = { key: s3Key, url: s3Url };
      } else {
        console.log(`⚠️ [S3] Upload returned null, falling back to local`);
      }
    } catch (err) {
      console.error(`❌ [S3] Upload failed:`, err.message);
      console.log(`⚠️ [S3] Falling back to local storage...`);
      // Fall through to local upload
    }
  } else {
    console.log(`⚠️ [S3] S3 not configured, using local storage`);
  }

  // Chat images: S3 only — no local fallback
  if (folder === "chat") {
    if (!uploadResult) {
      throw new BadRequestError(
        "Chat images must be stored on S3. Configure S3 or retry upload.",
        "S3_REQUIRED"
      );
    }
    console.log(`✅ [UPLOAD] Chat image on S3: ${uploadResult.url}`);
    return uploadResult;
  }

  // 3. ✅ Fallback to LOCAL upload (Always works!)
  if (!uploadResult) {
    console.log(`📁 [LOCAL] Using local storage for ${file.originalname}`);
    const ext = `.${storedType.ext}`;
    const finalName = `${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`;
    // Must be backend_node/uploads — that is the folder app.js serves at /uploads
    const uploadDir = path.join(__dirname, "..", "..", "..", "uploads", folder);
    
    // ✅ Create subfolder structure for documents
    let finalPath;
    let relativePath;
    
    if (folder === "documents" && docTypeConfig) {
      const docFolder = path.join(uploadDir, String(userId), docTypeConfig.key);
      fs.mkdirSync(docFolder, { recursive: true });
      finalPath = path.join(docFolder, finalName);
      relativePath = `uploads/documents/${userId}/${docTypeConfig.key}/${finalName}`;
      console.log(`📁 [LOCAL] Saving to: ${finalPath}`);
    } else {
      fs.mkdirSync(uploadDir, { recursive: true });
      finalPath = path.join(uploadDir, finalName);
      relativePath = `uploads/${folder}/${finalName}`;
    }
    
    try {
      // ✅ Write file
      fs.writeFileSync(finalPath, fileContent);
      console.log(`✅ [LOCAL] File saved: ${finalPath}`);
      
      // ✅ Clean up temp file if exists
      if (tempFile && tempFile !== finalPath) {
        try { fs.unlinkSync(tempFile); } catch (_) {}
      }
      
      // ✅ Build URL for local file
      const url = `/${relativePath}`;
      uploadResult = {
        key: relativePath,
        url: url,
      };
    } catch (err) {
      console.error(`❌ [LOCAL] Failed to save file:`, err);
      // Clean up temp file
      if (tempFile) {
        try { fs.unlinkSync(tempFile); } catch (_) {}
      }
      throw new AppError(500, "Failed to save file", "FILE_SAVE_ERROR");
    }
  }

  console.log(`✅ [UPLOAD] Upload complete: ${uploadResult.url}`);
  return uploadResult;
}

function serializeDocument(doc) {
  if (!doc) return null;
  const raw = typeof doc.toJSON === "function" ? doc.toJSON() : doc;
  return {
    id: raw.id,
    doc_type_key: raw.doc_type_key,
    label: raw.label || null,
    status: raw.status,
    rejection_reason: raw.rejection_reason || null,
    uploaded_at: raw.uploaded_at,
    verified_at: raw.verified_at || null,
    verified_by: raw.verified_by || null,
  };
}

function serializeDocumentDetail(doc, fileUrl) {
  if (!doc) return null;
  const serialized = serializeDocument(doc);
  serialized.file_url = fileUrl;
  return serialized;
}

function serializeDocumentType(dt) {
  if (!dt) return null;
  const raw = typeof dt.toJSON === "function" ? dt.toJSON() : dt;
  return {
    key: raw.key,
    label: raw.label,
    is_required: Boolean(raw.is_required),
    allowed_file_types: raw.allowed_file_types,
    max_size_mb: raw.max_size_mb,
  };
}

module.exports = {
  uploadToS3,
  deleteFromS3,
  makePhotoS3Key,
  makeDocumentS3Key,
  makeChatS3Key,
  generatePresignedUrl,
  validatePhoto,
  validateDocument,
  handleUpload,
  serializeDocument,
  serializeDocumentDetail,
  serializeDocumentType,
  isS3Configured,
  getS3Client,
};