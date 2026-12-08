const express = require("express");
const router = express.Router();
const multer = require("multer");
const {
  uploadMedia,
  downloadMedia,
  deleteMedia,
  listMedia,
  getMediaMetadata,
  getPresignedUploadUrl,
  getPresignedDownloadUrl,
  isB2Configured,
  getB2Config,
} = require("../services/storageService");
const { verifyAdminKey } = require("../middleware/adminAuth");
const { optionalAuth } = require("../middleware/authMiddleware");

// Configure Multer for memory buffer storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB maximum
  },
});

/**
 * GET /api/upload/status
 * Check if Backblaze B2 storage credentials are configured (never exposes secrets)
 */
router.get("/status", (req, res) => {
  const configured = isB2Configured();
  const cfg = getB2Config();
  res.json({
    b2Configured: configured,
    provider: configured ? "backblaze-b2" : "local-disk",
    storageType: configured ? "Backblaze B2 Object Storage" : "Local Backend Fallback",
    bucket: cfg.bucket || null,
    region: cfg.region || null,
    endpoint: cfg.endpoint || null,
    publicDomain: cfg.publicBaseUrl || null,
  });
});

/**
 * POST /api/upload/image
 * Upload anime poster, banner, avatar, or chat attachment
 */
router.post("/image", optionalAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No image file provided in 'file' field" });
    }

    const rawCategory = req.body.category || req.body.folder || "poster";
    const category =
      rawCategory === "anime-posters"
        ? "poster"
        : rawCategory === "anime-banners"
          ? "banner"
          : rawCategory; // poster | banner | avatar | chat
    const entityId = req.body.entityId || req.body.animeId || req.user?.uid || "general";

    const result = await uploadMedia({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      category,
      entityId,
    });

    res.status(201).json({
      success: true,
      url: result.url,
      key: result.key,
      storage: result.storage,
      size: result.size,
      mimeType: result.mimeType,
      notice: result.notice || null,
    });
  } catch (error) {
    console.error("[Upload Image Error]:", error);
    res.status(400).json({ error: error.message || "Failed to upload image asset" });
  }
});

/**
 * POST /api/upload/video
 * Upload anime episode video (Admin protected, multipart B2 for >= 10MB)
 */
router.post("/video", verifyAdminKey, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No video file provided in 'file' field" });
    }

    const entityId = req.body.animeId || "episodes";
    const result = await uploadMedia({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      category: "episode",
      entityId,
    });

    res.status(201).json({
      success: true,
      url: result.url,
      key: result.key,
      storage: result.storage,
      size: result.size,
      mimeType: result.mimeType,
      multipart: result.multipart || false,
      notice: result.notice || null,
    });
  } catch (error) {
    console.error("[Upload Video Error]:", error);
    res.status(400).json({ error: error.message || "Failed to upload video asset" });
  }
});

/**
 * POST /api/upload/presign/upload
 * Generate a Backblaze B2 presigned PUT URL for direct upload (Admin protected)
 */
router.post("/presign/upload", verifyAdminKey, async (req, res) => {
  try {
    const { originalName, mimeType, category, entityId, expiresIn } = req.body || {};
    if (!originalName || !mimeType) {
      return res.status(400).json({ error: "originalName and mimeType are required" });
    }

    const signed = await getPresignedUploadUrl({
      originalName,
      mimeType,
      category: category || "poster",
      entityId: entityId || "general",
      expiresIn,
    });

    res.json({ success: true, ...signed });
  } catch (error) {
    res.status(400).json({ error: error.message || "Failed to generate presigned upload URL" });
  }
});

/**
 * GET /api/upload/presign/download
 * Generate a Backblaze B2 presigned GET URL for download/playback
 */
router.get("/presign/download", optionalAuth, async (req, res) => {
  try {
    const key = req.query?.key;
    if (!key) {
      return res.status(400).json({ error: "Missing 'key' query parameter" });
    }

    const signed = await getPresignedDownloadUrl(key, {
      expiresIn: req.query?.expiresIn,
      downloadFilename: req.query?.filename,
    });

    res.json({ success: true, ...signed });
  } catch (error) {
    res.status(400).json({ error: error.message || "Failed to generate presigned download URL" });
  }
});

/**
 * GET /api/upload/list
 * List stored objects in Backblaze B2 (Admin protected)
 */
router.get("/list", verifyAdminKey, async (req, res) => {
  try {
    const result = await listMedia({
      prefix: req.query?.prefix || "",
      maxKeys: req.query?.maxKeys || 100,
      continuationToken: req.query?.continuationToken,
    });
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(500).json({ error: "List operation failed: " + error.message });
  }
});

/**
 * GET /api/upload/metadata
 * Retrieve object metadata via HeadObjectCommand (Admin protected)
 */
router.get("/metadata", verifyAdminKey, async (req, res) => {
  try {
    const key = req.query?.key;
    if (!key) {
      return res.status(400).json({ error: "Missing 'key' query parameter" });
    }
    const meta = await getMediaMetadata(key);
    res.status(meta.exists ? 200 : 404).json(meta);
  } catch (error) {
    res.status(500).json({ error: "Metadata lookup failed: " + error.message });
  }
});

/**
 * GET /api/upload/download
 * Stream stored asset from Backblaze B2 or local fallback
 */
router.get("/download", optionalAuth, async (req, res) => {
  try {
    const key = req.query?.key;
    if (!key) {
      return res.status(400).json({ error: "Missing 'key' query parameter" });
    }

    const result = await downloadMedia(key);
    res.setHeader("Content-Type", result.contentType || "application/octet-stream");
    if (result.contentLength !== undefined) {
      res.setHeader("Content-Length", result.contentLength);
    }

    if (typeof result.body?.pipe === "function") {
      result.body.pipe(res);
    } else if (result.body?.transformToByteArray) {
      const bytes = await result.body.transformToByteArray();
      res.send(Buffer.from(bytes));
    } else {
      res.send(result.body);
    }
  } catch (error) {
    res.status(error.status || 404).json({ error: error.message || "Asset download failed" });
  }
});

/**
 * DELETE /api/upload
 * Delete obsolete media asset from Backblaze B2 or local storage (Admin protected)
 */
router.delete("/", verifyAdminKey, async (req, res) => {
  try {
    const key = (req.body && req.body.key) || (req.query && req.query.key);
    if (!key) {
      return res.status(400).json({ error: "Missing 'key' of asset to delete" });
    }

    const success = await deleteMedia(key);
    res.json({
      success,
      message: success ? `Asset '${key}' deleted successfully` : "Failed to delete asset or not found",
    });
  } catch (error) {
    res.status(500).json({ error: "Delete operation failed: " + error.message });
  }
});

module.exports = router;
