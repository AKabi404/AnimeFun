const { verifyFirebaseToken } = require("../config/firebase");
const User = require("../models/User");
const Room = require("../models/Room");

/**
 * Enforces mandatory Firebase ID token authentication on protected routes.
 * Extracts the verified UID and attaches it to req.user.
 */
const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers["x-firebase-token"];

    if (!authHeader) {
      return res.status(401).json({
        error: "Unauthorized: Missing authentication token",
      });
    }

    const decoded = await verifyFirebaseToken(authHeader);
    if (!decoded || !decoded.uid) {
      return res.status(401).json({
        error: "Unauthorized: Invalid authentication credentials",
      });
    }

    req.user = {
      uid: decoded.uid,
      email: decoded.email || "",
      name: decoded.name || "",
    };

    next();
  } catch (error) {
    return res.status(401).json({
      error: "Unauthorized: " + (error.message || "Invalid or expired token"),
    });
  }
};

/**
 * Optional authentication: Attaches req.user if a valid token is present,
 * but allows unauthenticated access to continue.
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers["x-firebase-token"];
    if (authHeader) {
      const decoded = await verifyFirebaseToken(authHeader);
      if (decoded && decoded.uid) {
        req.user = {
          uid: decoded.uid,
          email: decoded.email || "",
        };
      }
    }
  } catch (err) {
    // Non-blocking for optional auth
  }
  next();
};

/**
 * Verifies room access permission:
 * - "global" is accessible to all
 * - 1-on-1 private rooms ("uidA_uidB") require the user to be one of the participants
 * - Watch party rooms require verified active membership
 */
const verifyRoomAccess = async (req, res, next) => {
  try {
    const { roomId } = req.params;
    
    // Global Chat is open to all
    if (roomId === "global") {
      return next();
    }

    // Extract user ID from authenticated token (preferred) or header fallback
    let currentUid = req.user?.uid;
    if (!currentUid) {
      const authHeader = req.headers.authorization || req.headers["x-firebase-token"];
      if (authHeader) {
        try {
          const decoded = await verifyFirebaseToken(authHeader);
          currentUid = decoded?.uid;
          req.user = { uid: currentUid };
        } catch (e) {
          // fallback check
        }
      }
    }

    // Fallback to legacy user-id header if token is not provided
    if (!currentUid) {
      currentUid = req.headers["user-id"];
    }

    if (!currentUid) {
      return res.status(401).json({ error: "Unauthorized: User identification required" });
    }

    // 1-on-1 Private Chat (e.g. userA_userB)
    if (roomId.includes("_")) {
      const participants = roomId.split("_");
      // Check if user's UID or MongoDB ID matches one of the participants
      let isParticipant = participants.includes(currentUid);

      if (!isParticipant && currentUid.match(/^[0-9a-fA-F]{24}$/)) {
        const u = await User.findById(currentUid).select("firebaseUid");
        if (u && participants.includes(u.firebaseUid)) {
          isParticipant = true;
        }
      }

      if (!isParticipant) {
        const u = await User.findOne({ firebaseUid: currentUid }).select("_id");
        if (u && participants.includes(u._id.toString())) {
          isParticipant = true;
        }
      }

      if (!isParticipant) {
        return res.status(403).json({ error: "Access Denied: You are not a participant in this conversation." });
      }
      return next();
    }

    // Watch Party Rooms (MongoDB ObjectId or custom Room Code)
    const room = await Room.findOne({
      $or: [
        { _id: roomId.match(/^[0-9a-fA-F]{24}$/) ? roomId : null },
        { roomId: roomId }
      ]
    });

    if (!room) {
      // Ephemeral or unknown room code: allow access
      return next();
    }

    // If private room, verify active membership
    if (room.isPrivate) {
      let requestingUser = await User.findOne({ firebaseUid: currentUid });
      if (!requestingUser && currentUid.match(/^[0-9a-fA-F]{24}$/)) {
        requestingUser = await User.findById(currentUid);
      }

      const memberIds = (room.activeMembers || []).map((m) => m.toString());
      const isMember = requestingUser && memberIds.includes(requestingUser._id.toString());
      const isHost = requestingUser && room.host && room.host.toString() === requestingUser._id.toString();

      if (!isMember && !isHost) {
        return res.status(403).json({ error: "Access Denied: Private watch party requires invitation or passcode." });
      }
    }

    next();
  } catch (error) {
    console.error("[Room Auth Error]:", error);
    res.status(500).json({ error: "Authorization check failed" });
  }
};

module.exports = {
  requireAuth,
  optionalAuth,
  verifyRoomAccess,
};