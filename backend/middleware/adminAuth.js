const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// In-memory rate limiting and brute-force tracking
const failedAttempts = new Map();

/**
 * Dynamically gets the configured ADMIN_SECRET_KEY from .env or process.env
 * Rejects fallback to insecure hardcoded defaults.
 */
const getAdminKey = () => {
  try {
    const envPath = path.resolve(__dirname, "../.env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(/^ADMIN_SECRET_KEY=(.+)$/m);
      if (match && match[1]) {
        return match[1].trim().replace(/^["']|["']$/g, "");
      }
    }
  } catch (e) {
    // fallback to process.env
  }
  return process.env.ADMIN_SECRET_KEY || "";
};

/**
 * Timing-safe string comparison to protect against side-channel timing attacks
 */
const safeCompare = (a, b) => {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") return false;
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

/**
 * Middleware to verify Admin Master Key for CMS operations
 * - Rejects sensitive passkeys in URL query parameters
 * - Enforces rate limiting on repeated failed attempts
 * - Clears lockout immediately when correct passkey is supplied
 */
const verifyAdminKey = (req, res, next) => {
  // Query parameters are strictly disallowed for sensitive credentials
  if (req.query.adminKey) {
    return res.status(400).json({
      error: "Bad Request: Passing administrative passkeys via URL query parameters is prohibited.",
    });
  }

  const adminKey = (
    req.headers["x-admin-key"] ||
    req.headers["admin-key"] ||
    (req.body && req.body.adminKey)
  )?.toString()?.trim();

  const configuredKey = getAdminKey();
  const clientIp = req.ip || req.connection?.remoteAddress || "unknown";

  // Check if system administrator key is configured
  if (!configuredKey) {
    console.error("[Admin Security Error] ADMIN_SECRET_KEY is not defined in environment variables!");
    return res.status(500).json({
      error: "Server configuration error: Admin passkey is not configured in environment.",
    });
  }

  // 1. Verify credentials using timing-safe comparison
  if (adminKey && safeCompare(adminKey, configuredKey)) {
    // Valid admin: reset any previous failed attempts for this IP
    failedAttempts.delete(clientIp);
    return next();
  }

  // 2. Invalid or missing key: check if IP is currently locked out
  const attemptInfo = failedAttempts.get(clientIp);
  if (attemptInfo && attemptInfo.count >= 10) {
    const timeRemaining = Math.ceil((attemptInfo.lockUntil - Date.now()) / 1000);
    if (timeRemaining > 0) {
      return res.status(429).json({
        error: `Too many failed attempts. Admin access temporarily locked for safety. Please try again in ${timeRemaining}s.`,
        retryAfter: `${timeRemaining} seconds`,
      });
    } else {
      failedAttempts.delete(clientIp);
    }
  }

  // 3. Increment failed attempts and apply lockout if threshold reached
  const current = failedAttempts.get(clientIp) || { count: 0, lockUntil: 0 };
  current.count += 1;
  if (current.count >= 10) {
    current.lockUntil = Date.now() + 5 * 60 * 1000; // 5 min lockout
    console.warn(`[Security Alert] IP ${clientIp} locked out after 10 failed admin attempts.`);
  }
  failedAttempts.set(clientIp, current);

  return res.status(401).json({
    error: "Unauthorized: Invalid or missing Admin Master Passkey.",
    attemptsRemaining: Math.max(0, 10 - current.count),
  });
};

module.exports = {
  verifyAdminKey,
  getAdminKey,
};
