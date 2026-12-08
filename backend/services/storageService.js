const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { Upload } = require("@aws-sdk/lib-storage");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

/**
 * Backblaze B2 Storage Service
 * Uses the AWS SDK for JavaScript v3 with Backblaze B2's S3-compatible API.
 */

const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const ALLOWED_VIDEO_MIMES = ["video/mp4", "video/webm", "video/quicktime", "video/x-matroska"];

const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_VIDEO_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB
const MULTIPART_THRESHOLD_BYTES = 10 * 1024 * 1024; // 10 MB

// Local storage fallback directory
const LOCAL_UPLOADS_DIR = path.resolve(__dirname, "../public/uploads");
if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
  fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
}

function extractRegionFromEndpoint(endpoint) {
  if (!endpoint) return "";
  const match = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
  return match ? match[1] : "";
}

function getB2Config() {
  const endpointRaw = (process.env.B2_ENDPOINT || "").trim().replace(/\/$/, "");
  const region = (process.env.B2_REGION || "").trim() || extractRegionFromEndpoint(endpointRaw);
  const endpoint = endpointRaw || (region ? `https://s3.${region}.backblazeb2.com` : "");
  const bucket = (process.env.B2_BUCKET_NAME || "").trim();
  const applicationKeyId = (process.env.B2_APPLICATION_KEY_ID || "").trim();
  const applicationKey = (process.env.B2_APPLICATION_KEY || "").trim();
  const publicBaseUrl = (process.env.B2_PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");

  return {
    region,
    endpoint,
    bucket,
    applicationKeyId,
    applicationKey,
    publicBaseUrl,
  };
}

function isB2Configured() {
  const cfg = getB2Config();
  return !!(cfg.region && cfg.endpoint && cfg.bucket && cfg.applicationKeyId && cfg.applicationKey);
}

function getB2Client() {
  const cfg = getB2Config();
  if (!cfg.region || !cfg.endpoint || !cfg.applicationKeyId || !cfg.applicationKey) {
    return null;
  }

  return new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.applicationKeyId,
      secretAccessKey: cfg.applicationKey,
    },
    forcePathStyle: false,
    // Keep flexible checksum calculation optional for S3-compatible Backblaze B2 endpoints
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

function sanitizeKey(key) {
  if (!key || typeof key !== "string") return "";
  return key.replace(/^\/+/, "").replace(/\.\./g, "");
}

function getPublicUrl(key) {
  const cleanKey = sanitizeKey(key);
  const cfg = getB2Config();
  if (cfg.publicBaseUrl) {
    return `${cfg.publicBaseUrl}/${cleanKey}`;
  }
  if (cfg.bucket && cfg.region) {
    return `https://${cfg.bucket}.s3.${cfg.region}.backblazeb2.com/${cleanKey}`;
  }
  return `/uploads/${cleanKey.replace(/\//g, "_")}`;
}

/**
 * Builds standard, clean object key based on model hierarchy
 */
function buildObjectKey(category, entityId, originalName) {
  const safeExt = path.extname(originalName || "").toLowerCase() || ".bin";
  const uniqueId = crypto.randomBytes(6).toString("hex");
  const timestamp = Date.now();
  const sanitizedEntity = (entityId || "common").toString().replace(/[^a-zA-Z0-9_-]/g, "");

  switch (category) {
    case "poster":
      return `anime/${sanitizedEntity}/poster/${timestamp}_${uniqueId}${safeExt}`;
    case "banner":
      return `anime/${sanitizedEntity}/banner/${timestamp}_${uniqueId}${safeExt}`;
    case "episode":
      return `anime/${sanitizedEntity}/episodes/${timestamp}_${uniqueId}${safeExt}`;
    case "avatar":
      return `users/${sanitizedEntity}/avatars/${timestamp}_${uniqueId}${safeExt}`;
    case "chat":
      return `chat/${sanitizedEntity}/attachments/${timestamp}_${uniqueId}${safeExt}`;
    default:
      return `media/${sanitizedEntity}/${timestamp}_${uniqueId}${safeExt}`;
  }
}

/**
 * Validates file buffer, MIME type, and size
 */
function validateUploadFile(buffer, mimeType, isVideo = false) {
  if (!buffer || buffer.length === 0) {
    throw new Error("Empty file buffer received");
  }

  const allowedMimes = isVideo ? ALLOWED_VIDEO_MIMES : ALLOWED_IMAGE_MIMES;
  const maxSize = isVideo ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;

  if (!allowedMimes.includes(mimeType)) {
    throw new Error(
      `Unsupported file type '${mimeType}'. Allowed: ${allowedMimes.join(", ")}`
    );
  }

  if (buffer.length > maxSize) {
    const maxMb = Math.round(maxSize / (1024 * 1024));
    throw new Error(`File size exceeds maximum allowed limit of ${maxMb}MB.`);
  }

  return true;
}

function validateMimeOnly(mimeType, isVideo = false) {
  const allowedMimes = isVideo ? ALLOWED_VIDEO_MIMES : ALLOWED_IMAGE_MIMES;
  if (!allowedMimes.includes(mimeType)) {
    throw new Error(
      `Unsupported file type '${mimeType}'. Allowed: ${allowedMimes.join(", ")}`
    );
  }
  return true;
}

/**
 * Uploads media asset to Backblaze B2 (using PutObjectCommand or Multipart Upload for large files),
 * with local fallback if Backblaze B2 is not configured.
 */
async function uploadMedia({ buffer, originalName, mimeType, category = "poster", entityId = "default" }) {
  const isVideo = ALLOWED_VIDEO_MIMES.includes(mimeType);
  validateUploadFile(buffer, mimeType, isVideo);

  const key = buildObjectKey(category, entityId, originalName);
  const safeOriginal = (originalName || "asset").replace(/[^\w.\-]/g, "_").slice(0, 120);

  if (isB2Configured()) {
    const s3 = getB2Client();
    const { bucket, region } = getB2Config();

    const params = {
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      Metadata: {
        category: String(category),
        entityid: String(entityId),
        originalname: safeOriginal,
      },
    };

    const isMultipart = buffer.length >= MULTIPART_THRESHOLD_BYTES;
    if (isMultipart) {
      const parallelUpload = new Upload({
        client: s3,
        params,
        queueSize: 4,
        partSize: 10 * 1024 * 1024, // 10 MB parts
        leavePartsOnError: false,
      });
      await parallelUpload.done();
    } else {
      await s3.send(new PutObjectCommand(params));
    }

    const publicUrl = getPublicUrl(key);

    return {
      storage: "backblaze_b2",
      key,
      url: publicUrl,
      bucket,
      region,
      size: buffer.length,
      mimeType,
      multipart: isMultipart,
    };
  }

  // Graceful local fallback (saves file to backend/public/uploads/)
  const localFilePath = path.join(LOCAL_UPLOADS_DIR, key.replace(/\//g, "_"));
  fs.writeFileSync(localFilePath, buffer);

  const localUrl = `/uploads/${path.basename(localFilePath)}`;

  return {
    storage: "local_fallback",
    key,
    url: localUrl,
    size: buffer.length,
    mimeType,
    multipart: false,
    notice: "Backblaze B2 credentials not yet configured. Saved to local backend storage.",
  };
}

/**
 * Downloads/retrieves a media object stream from Backblaze B2 (GetObjectCommand) or local storage
 */
async function downloadMedia(key) {
  const cleanKey = sanitizeKey(key);
  if (!cleanKey) {
    throw new Error("Invalid object key");
  }

  if (isB2Configured()) {
    const s3 = getB2Client();
    const { bucket } = getB2Config();
    const res = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
      })
    );

    return {
      storage: "backblaze_b2",
      key: cleanKey,
      body: res.Body,
      contentType: res.ContentType || "application/octet-stream",
      contentLength: res.ContentLength,
      metadata: res.Metadata || {},
      eTag: res.ETag,
    };
  }

  const localFile = path.join(LOCAL_UPLOADS_DIR, cleanKey.replace(/\//g, "_"));
  if (!fs.existsSync(localFile)) {
    const err = new Error("Asset not found");
    err.status = 404;
    throw err;
  }

  const stat = fs.statSync(localFile);
  return {
    storage: "local_fallback",
    key: cleanKey,
    body: fs.createReadStream(localFile),
    contentType: "application/octet-stream",
    contentLength: stat.size,
    metadata: {},
  };
}

/**
 * Deletes media asset from Backblaze B2 (DeleteObjectCommand) or local storage
 */
async function deleteMedia(key) {
  const cleanKey = sanitizeKey(key);
  if (!cleanKey) return false;

  if (isB2Configured()) {
    try {
      const s3 = getB2Client();
      const { bucket } = getB2Config();
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: cleanKey }));
      return true;
    } catch (err) {
      console.error(`[Backblaze B2 Delete Error] Key: ${cleanKey}:`, err.message);
      return false;
    }
  }

  // Local file fallback removal
  try {
    const localFile = path.join(LOCAL_UPLOADS_DIR, cleanKey.replace(/\//g, "_"));
    if (fs.existsSync(localFile)) {
      fs.unlinkSync(localFile);
      return true;
    }
  } catch (err) {
    // ignore
  }

  return false;
}

/**
 * Lists objects stored in Backblaze B2 (ListObjectsV2Command) or local fallback directory
 */
async function listMedia({ prefix = "", maxKeys = 100, continuationToken } = {}) {
  const safeMaxKeys = Math.min(Math.max(parseInt(maxKeys, 10) || 100, 1), 1000);
  const cleanPrefix = sanitizeKey(prefix);

  if (isB2Configured()) {
    const s3 = getB2Client();
    const { bucket } = getB2Config();
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: cleanPrefix || undefined,
        MaxKeys: safeMaxKeys,
        ContinuationToken: continuationToken || undefined,
      })
    );

    return {
      storage: "backblaze_b2",
      bucket,
      items: (res.Contents || []).map((obj) => ({
        key: obj.Key,
        size: obj.Size,
        lastModified: obj.LastModified,
        eTag: obj.ETag,
        url: getPublicUrl(obj.Key),
      })),
      isTruncated: !!res.IsTruncated,
      nextContinuationToken: res.NextContinuationToken || null,
    };
  }

  // Local fallback file listing
  const files = fs.existsSync(LOCAL_UPLOADS_DIR) ? fs.readdirSync(LOCAL_UPLOADS_DIR) : [];
  const normalizedPrefix = cleanPrefix.replace(/\//g, "_");
  const filtered = files
    .filter((file) => !normalizedPrefix || file.startsWith(normalizedPrefix))
    .slice(0, safeMaxKeys)
    .map((file) => {
      const stat = fs.statSync(path.join(LOCAL_UPLOADS_DIR, file));
      return {
        key: file,
        size: stat.size,
        lastModified: stat.mtime,
        url: `/uploads/${file}`,
      };
    });

  return {
    storage: "local_fallback",
    bucket: null,
    items: filtered,
    isTruncated: false,
    nextContinuationToken: null,
  };
}

/**
 * Retrieves metadata for a stored object via HeadObjectCommand (or fs.statSync locally)
 */
async function getMediaMetadata(key) {
  const cleanKey = sanitizeKey(key);
  if (!cleanKey) {
    throw new Error("Invalid object key");
  }

  if (isB2Configured()) {
    const s3 = getB2Client();
    const { bucket } = getB2Config();
    try {
      const res = await s3.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: cleanKey,
        })
      );
      return {
        exists: true,
        storage: "backblaze_b2",
        key: cleanKey,
        contentType: res.ContentType,
        contentLength: res.ContentLength,
        lastModified: res.LastModified,
        eTag: res.ETag,
        metadata: res.Metadata || {},
        url: getPublicUrl(cleanKey),
      };
    } catch (err) {
      if (err.$metadata?.httpStatusCode === 404 || err.name === "NotFound") {
        return { exists: false, key: cleanKey };
      }
      throw err;
    }
  }

  const localFile = path.join(LOCAL_UPLOADS_DIR, cleanKey.replace(/\//g, "_"));
  if (!fs.existsSync(localFile)) {
    return { exists: false, key: cleanKey };
  }
  const stat = fs.statSync(localFile);
  return {
    exists: true,
    storage: "local_fallback",
    key: cleanKey,
    contentLength: stat.size,
    lastModified: stat.mtime,
    metadata: {},
    url: `/uploads/${path.basename(localFile)}`,
  };
}

/**
 * Generates a presigned PUT URL for direct client uploads to Backblaze B2
 */
async function getPresignedUploadUrl({
  originalName,
  mimeType,
  category = "poster",
  entityId = "default",
  expiresIn = 900,
}) {
  const isVideo = ALLOWED_VIDEO_MIMES.includes(mimeType);
  validateMimeOnly(mimeType, isVideo);

  const key = buildObjectKey(category, entityId, originalName);
  const safeExpires = Math.min(Math.max(parseInt(expiresIn, 10) || 900, 60), 3600);

  if (!isB2Configured()) {
    throw new Error("Backblaze B2 must be configured to generate presigned upload URLs.");
  }

  const s3 = getB2Client();
  const { bucket } = getB2Config();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: mimeType,
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: safeExpires });
  return {
    storage: "backblaze_b2",
    method: "PUT",
    uploadUrl,
    key,
    publicUrl: getPublicUrl(key),
    expiresIn: safeExpires,
    headers: { "Content-Type": mimeType },
  };
}

/**
 * Generates a presigned GET URL for temporary/private downloads from Backblaze B2
 */
async function getPresignedDownloadUrl(key, { expiresIn = 3600, downloadFilename } = {}) {
  const cleanKey = sanitizeKey(key);
  if (!cleanKey) {
    throw new Error("Invalid object key");
  }

  const safeExpires = Math.min(Math.max(parseInt(expiresIn, 10) || 3600, 60), 86400);

  if (!isB2Configured()) {
    return {
      storage: "local_fallback",
      url: `/uploads/${cleanKey.replace(/\//g, "_")}`,
      key: cleanKey,
      expiresIn: safeExpires,
    };
  }

  const s3 = getB2Client();
  const { bucket } = getB2Config();
  const safeFilename = downloadFilename
    ? String(downloadFilename).replace(/[^a-zA-Z0-9._-]/g, "_")
    : "";

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: cleanKey,
    ...(safeFilename
      ? { ResponseContentDisposition: `attachment; filename="${safeFilename}"` }
      : {}),
  });

  const url = await getSignedUrl(s3, command, { expiresIn: safeExpires });
  return {
    storage: "backblaze_b2",
    url,
    key: cleanKey,
    expiresIn: safeExpires,
  };
}

module.exports = {
  uploadMedia,
  downloadMedia,
  deleteMedia,
  listMedia,
  getMediaMetadata,
  getPresignedUploadUrl,
  getPresignedDownloadUrl,
  isB2Configured,
  getB2Config,
  getB2Client,
  getPublicUrl,
  buildObjectKey,
};
