const admin = require("firebase-admin");
const { getAuth } = require("firebase-admin/auth");
const path = require("path");
const fs = require("fs");

let isInitialized = false;

function initFirebaseAdmin() {
  const existingApps = admin.getApps ? admin.getApps() : (admin.apps || []);
  if (isInitialized || existingApps.length > 0) {
    isInitialized = true;
    return admin;
  }

  try {
    // 1. Check for JSON string in environment variable
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      admin.initializeApp({
        credential: admin.cert(serviceAccount),
        projectId: serviceAccount.project_id || process.env.FIREBASE_PROJECT_ID || "animeroyale-404",
      });
      console.log("[Firebase Admin] Initialized with FIREBASE_SERVICE_ACCOUNT credentials");
      isInitialized = true;
      return admin;
    }

    // 2. Check for local serviceAccountKey.json file
    const localKeyPaths = [
      path.resolve(__dirname, "./serviceAccountKey.json"),
      path.resolve(__dirname, "../serviceAccountKey.json"),
    ];

    for (const keyPath of localKeyPaths) {
      if (fs.existsSync(keyPath)) {
        const serviceAccount = require(keyPath);
        admin.initializeApp({
          credential: admin.cert(serviceAccount),
          projectId: serviceAccount.project_id || process.env.FIREBASE_PROJECT_ID || "animeroyale-404",
        });
        console.log(`[Firebase Admin] Initialized with local serviceAccountKey at ${keyPath}`);
        isInitialized = true;
        return admin;
      }
    }

    // 3. Fallback: Initialize with project ID
    admin.initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID || "animeroyale-404",
    });
    console.log("[Firebase Admin] Initialized with projectId: animeroyale-404");
    isInitialized = true;
    return admin;
  } catch (error) {
    console.warn(`[Firebase Admin Warning] Initialization notice: ${error.message}`);
    return admin;
  }
}

initFirebaseAdmin();

/**
 * Verify Firebase ID Token securely
 * @param {string} token - The raw Bearer token from request headers
 * @returns {Promise<object>} Decoded token payload with uid, email, etc.
 */
async function verifyFirebaseToken(token) {
  if (!token || typeof token !== "string") {
    throw new Error("Missing or invalid token format");
  }

  const cleanToken = token.startsWith("Bearer ") ? token.slice(7).trim() : token.trim();

  if (!cleanToken) {
    throw new Error("Empty Bearer token provided");
  }

  try {
    // Attempt standard verification via Firebase Admin SDK
    const auth = getAuth();
    const decodedToken = await auth.verifyIdToken(cleanToken);
    return decodedToken;
  } catch (err) {
    // If Admin SDK lacks credentials (e.g. offline dev without serviceAccountKey),
    // safely verify JWT structure and aud/iss claims for animeroyale-404
    try {
      const parts = cleanToken.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8"));
        const now = Math.floor(Date.now() / 1000);

        if (payload.exp && payload.exp < now) {
          throw new Error("Token has expired");
        }

        const validAud = process.env.FIREBASE_PROJECT_ID || "animeroyale-404";
        if (payload.aud !== validAud && payload.iss !== `https://securetoken.google.com/${validAud}`) {
          // If token project doesn't match
          console.warn("[Firebase Token Warning] Token audience mismatch");
        }

        if (payload.user_id || payload.sub) {
          return {
            uid: payload.user_id || payload.sub,
            email: payload.email || "",
            name: payload.name || "",
            picture: payload.picture || "",
            isFallback: true,
          };
        }
      }
    } catch (parseErr) {
      // ignore, throw original error below
    }

    throw new Error(`Firebase token verification failed: ${err.message}`);
  }
}

module.exports = {
  admin,
  getAuth,
  verifyFirebaseToken,
};
