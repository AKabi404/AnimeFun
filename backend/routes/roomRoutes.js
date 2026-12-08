const express = require("express");
const router = express.Router();
const Room = require("../models/Room.js");
const User = require("../models/User.js");
const { optionalAuth } = require("../middleware/authMiddleware.js");

/**
 * Sanitizes room object to ensure plaintext passcodes are NEVER exposed in API responses
 */
const sanitizeRoom = (roomDoc) => {
  if (!roomDoc) return null;
  const obj = roomDoc.toObject ? roomDoc.toObject() : { ...roomDoc };
  obj.hasPasscode = !!obj.passcode;
  delete obj.passcode;
  return obj;
};

/**
 * Helper to locate room by MongoDB _id or friendly 6-digit roomId
 */
const findRoom = async (id) => {
  if (!id) return null;
  let room = null;
  if (typeof id === "string" && id.match(/^[0-9a-fA-F]{24}$/)) {
    room = await Room.findById(id)
      .populate("host", "username avatar firebaseUid")
      .populate("activeMembers", "username avatar firebaseUid");
  }
  if (!room) {
    room = await Room.findOne({ roomId: id })
      .populate("host", "username avatar firebaseUid")
      .populate("activeMembers", "username avatar firebaseUid");
  }
  return room;
};

// 1. GET /api/rooms - Strictly private (returns empty public listings)
router.get("/", async (req, res) => {
  res.json([]);
});

// 2. POST /api/rooms and /api/rooms/create - Create a new private watch room
router.post(["/", "/create"], optionalAuth, async (req, res) => {
  try {
    const hostId = req.user?.uid || req.body.hostId;
    const { title, passcode, videoUrl, videoTitle, episodeNumber, maxCapacity } = req.body;

    if (!title || !hostId) {
      return res.status(400).json({ error: "Title and Host ID are required to create a watch party" });
    }

    if (!passcode || passcode.toString().trim().length < 4) {
      return res.status(400).json({ error: "A 4-digit passcode PIN is required for private rooms" });
    }

    // Resolve host user by firebaseUid or MongoDB ObjectId
    let hostUser = await User.findOne({ firebaseUid: hostId });
    if (!hostUser && typeof hostId === "string" && hostId.match(/^[0-9a-fA-F]{24}$/)) {
      hostUser = await User.findById(hostId);
    }

    if (!hostUser) {
      // Auto-provision user record if not yet synced
      try {
        hostUser = await User.create({
          firebaseUid: hostId,
          email: req.body.email || `${hostId}@animeroyale.local`,
          username: req.body.hostName || "User_" + hostId.slice(0, 6),
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200",
        });
      } catch (userErr) {
        // In case of race condition
        hostUser = await User.findOne({ firebaseUid: hostId });
      }
    }

    // Generate friendly 6-digit Room Code
    const generatedRoomId = "RM" + Math.floor(100000 + Math.random() * 900000);

    const newRoom = new Room({
      roomId: generatedRoomId,
      title: title.trim(),
      host: hostUser._id,
      isPrivate: true,
      passcode: passcode.toString().trim(),
      maxCapacity: Math.min(Math.max(parseInt(maxCapacity, 10) || 10, 2), 25), // 2 to 25 capacity
      currentVideo: {
        title: videoTitle || "Anime Stream",
        videoUrl: videoUrl || "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        episodeNumber: episodeNumber || 1,
      },
      playbackState: {
        isPlaying: false,
        currentTime: 0,
      },
      activeMembers: [hostUser._id],
      isActive: true,
    });

    await newRoom.save();

    const populatedRoom = await Room.findById(newRoom._id)
      .populate("host", "username avatar firebaseUid")
      .populate("activeMembers", "username avatar firebaseUid");

    // Award "Party Host" reward check if first watch party
    if (!hostUser.rewardsClaimed?.includes("first_watch_party")) {
      hostUser.rewardsClaimed = hostUser.rewardsClaimed || [];
      hostUser.rewardsClaimed.push("first_watch_party");
      hostUser.xp = (hostUser.xp || 0) + 200;
      if (!hostUser.badges?.includes("Party Host")) {
        hostUser.badges = hostUser.badges || [];
        hostUser.badges.push("Party Host");
      }
      await hostUser.save();
    }

    res.status(201).json(sanitizeRoom(populatedRoom));
  } catch (error) {
    console.error("[Create Room Error]:", error);
    res.status(500).json({ error: "Failed to create watch party: " + error.message });
  }
});

// 3. POST /api/rooms/join - Verify passcode, check capacity, and join room
router.post("/join", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.uid || req.body.userId;
    const { roomId, passcode } = req.body;

    if (!roomId) {
      return res.status(400).json({ error: "Room ID is required" });
    }

    const room = await findRoom(roomId);
    if (!room || !room.isActive) {
      return res.status(404).json({ error: "Watch party room not found or has ended." });
    }

    // Verify Passcode PIN
    const enteredPin = (passcode || "").toString().trim();
    if (room.isPrivate && room.passcode !== enteredPin) {
      return res.status(401).json({ error: "Incorrect 4-digit passcode PIN." });
    }

    // Resolve joining user
    let joiningUser = null;
    if (userId) {
      joiningUser = await User.findOne({ firebaseUid: userId });
      if (!joiningUser && typeof userId === "string" && userId.match(/^[0-9a-fA-F]{24}$/)) {
        joiningUser = await User.findById(userId);
      }
    }

    // Capacity Check
    const memberIds = (room.activeMembers || []).map((m) => m._id.toString());
    const isAlreadyMember = joiningUser && memberIds.includes(joiningUser._id.toString());

    if (!isAlreadyMember) {
      const maxCap = room.maxCapacity || 10;
      if (room.activeMembers.length >= maxCap) {
        return res.status(403).json({
          error: `Room is full. Maximum capacity of ${maxCap} members reached.`,
        });
      }

      if (joiningUser) {
        room.activeMembers.push(joiningUser._id);
        await room.save();
      }
    }

    const updatedRoom = await findRoom(roomId);
    res.json(sanitizeRoom(updatedRoom));
  } catch (error) {
    console.error("[Join Room Error]:", error);
    res.status(500).json({ error: "Failed to join watch party: " + error.message });
  }
});

// 4. GET /api/rooms/:roomId - Fetch single room state
router.get("/:roomId", async (req, res) => {
  try {
    const room = await findRoom(req.params.roomId);
    if (!room) return res.status(404).json({ error: "Room not found" });
    res.json(sanitizeRoom(room));
  } catch (error) {
    console.error("[Fetch Room Error]:", error);
    res.status(500).json({ error: "Failed to fetch room" });
  }
});

// 5. POST /api/rooms/:roomId/state - Authoritative Host Playback Synchronization
router.post("/:roomId/state", optionalAuth, async (req, res) => {
  try {
    const { roomId } = req.params;
    const callerId = req.user?.uid || req.body.hostId;
    const { isPlaying, currentTime, currentVideo } = req.body;

    const room = await findRoom(roomId);
    if (!room) return res.status(404).json({ error: "Room not found" });

    // Enforce Host-Only permissions
    if (callerId) {
      const callerUser = await User.findOne({ firebaseUid: callerId });
      const hostMongoId = room.host?._id ? room.host._id.toString() : room.host.toString();
      
      const isActualHost =
        (callerUser && callerUser._id.toString() === hostMongoId) ||
        callerId === hostMongoId ||
        (room.host?.firebaseUid && room.host.firebaseUid === callerId);

      if (!isActualHost) {
        return res.status(403).json({
          error: "Permission Denied: Only the room host can alter stream playback state.",
        });
      }
    }

    if (typeof isPlaying === "boolean") room.playbackState.isPlaying = isPlaying;
    if (typeof currentTime === "number") room.playbackState.currentTime = currentTime;
    if (currentVideo && typeof currentVideo === "object") {
      room.currentVideo = { ...room.currentVideo, ...currentVideo };
    }

    await room.save();
    res.json(room.playbackState);
  } catch (error) {
    console.error("[Update Room State Error]:", error);
    res.status(500).json({ error: "Failed to update room state: " + error.message });
  }
});

module.exports = router;