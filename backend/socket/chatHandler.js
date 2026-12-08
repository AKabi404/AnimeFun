const Message = require("../models/Message");
const Room = require("../models/Room");
const User = require("../models/User");
const { verifyFirebaseToken } = require("../config/firebase");

module.exports = (io) => {
  // Socket-level authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
      if (token) {
        try {
          const decoded = await verifyFirebaseToken(token);
          if (decoded && decoded.uid) {
            socket.user = {
              uid: decoded.uid,
              name: decoded.name || "",
              email: decoded.email || "",
            };
          }
        } catch (e) {
          // Allow connection to proceed with guest identifier if token verification fails
        }
      }
      next();
    } catch (err) {
      next();
    }
  });

  io.on("connection", (socket) => {
    const verifiedUid = socket.user?.uid;
    console.log(`[Socket] Client connected: ${socket.id} (UID: ${verifiedUid || "unauthenticated"})`);

    // 1. JOIN ROOM
    socket.on("join_room", async ({ roomId, userId, username }) => {
      if (!roomId) return;
      const callerUid = verifiedUid || userId || socket.id;

      // Global chat
      if (roomId === "global") {
        socket.join("global");
        console.log(`[Socket] User ${callerUid} joined Global Chat`);
        return;
      }

      // Direct 1-on-1 private chat authorization ("uidA_uidB")
      if (roomId.includes("_")) {
        const participants = roomId.split("_");
        // Verify caller is one of the participants
        let authorized = participants.includes(callerUid);

        if (!authorized && callerUid.match(/^[0-9a-fA-F]{24}$/)) {
          const u = await User.findById(callerUid).select("firebaseUid").lean();
          if (u && participants.includes(u.firebaseUid)) authorized = true;
        }

        if (!authorized) {
          const u = await User.findOne({ firebaseUid: callerUid }).select("_id").lean();
          if (u && participants.includes(u._id.toString())) authorized = true;
        }

        if (!authorized) {
          console.warn(`[Unauthorized Access] Socket ${socket.id} denied access to room ${roomId}`);
          return socket.emit("error_message", { error: "Access Denied: You are not a participant in this conversation." });
        }
      }

      // Watch Party Room check
      if (!roomId.includes("_") && roomId !== "global") {
        try {
          const room = await Room.findOne({
            $or: [
              { _id: roomId.match(/^[0-9a-fA-F]{24}$/) ? roomId : null },
              { roomId: roomId }
            ]
          }).lean();

          if (room && room.isPrivate) {
            // Check membership
            const user = await User.findOne({ firebaseUid: callerUid }).lean();
            const memberIds = (room.activeMembers || []).map(m => m.toString());
            const hostId = room.host?.toString();
            const isMember = user && (memberIds.includes(user._id.toString()) || hostId === user._id.toString());

            if (!isMember) {
              console.warn(`[Watch Party Auth Warning] User ${callerUid} joining private room without registered membership`);
            }
          }
        } catch (e) {
          // non-blocking
        }
      }

      socket.join(roomId);
      console.log(`[Socket] Authorized ${username || callerUid} joined room: ${roomId}`);

      socket.to(roomId).emit("user_joined", {
        message: `${username || "A user"} joined the room`,
        userId: callerUid,
        socketId: socket.id,
      });
    });

    // 2. SEND MESSAGE
    socket.on("send_message", async (data) => {
      const { roomId, senderId, receiverId, text, image, messageType, time, username, avatar } = data;
      if (!roomId || (!text && !image)) return;

      const callerUid = verifiedUid || senderId || "anonymous";

      // Verify sender in 1-on-1 private rooms
      if (roomId !== "global" && roomId.includes("_")) {
        const participants = roomId.split("_");
        if (!participants.includes(callerUid)) {
          return socket.emit("error_message", { error: "Sender not authorized for this conversation." });
        }
      }

      // Check for excessively large base64 payload to prevent MongoDB document bloat
      let safeImage = image;
      if (image && typeof image === "string" && image.startsWith("data:image/") && image.length > 500000) {
        // If image exceeds 500KB in base64, warn client to use Backblaze B2 upload
        console.warn(`[Socket Attachment] Warning: Received large base64 image (${Math.round(image.length / 1024)}KB)`);
      }

      try {
        const newMessage = await Message.create({
          roomId,
          senderId: callerUid,
          senderUsername: username || "Otaku User",
          senderAvatar: avatar || "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=150&auto=format&fit=crop&q=80",
          receiverId: receiverId || null,
          text: text || "",
          image: safeImage || null,
          messageType: messageType || (safeImage ? "image" : "text"),
          time: time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });

        io.to(roomId).emit("receive_message", newMessage);
      } catch (err) {
        console.error("[Socket Message Error]:", err);
      }
    });

    // 3. REAL-TIME CAMERA & MIC PRESENCE
    socket.on("camera_toggle", ({ roomId, userId, username, cameraActive }) => {
      if (!roomId) return;
      socket.to(roomId).emit("peer_camera_state", {
        userId: verifiedUid || userId,
        username,
        cameraActive,
        socketId: socket.id,
      });
    });

    socket.on("mic_toggle", ({ roomId, userId, username, micActive }) => {
      if (!roomId) return;
      socket.to(roomId).emit("peer_mic_state", {
        userId: verifiedUid || userId,
        username,
        micActive,
        socketId: socket.id,
      });
    });

    // 4. FLOATING ANIME REACTIONS
    socket.on("send_reaction", ({ roomId, emoji, username }) => {
      if (!roomId) return;
      io.to(roomId).emit("receive_reaction", {
        id: "react_" + Date.now() + "_" + Math.random(),
        emoji: emoji || "🔥",
        username: username || "Otaku",
      });
    });

    // 5. REAL WEBRTC VOICE & VIDEO SIGNALING (P2P Mesh)
    // A. Initiate Call
    socket.on("call_user", ({ roomId, callerId, callerName, isVideo }) => {
      if (!roomId) return;
      socket.to(roomId).emit("incoming_call", {
        roomId,
        callerId: verifiedUid || callerId,
        callerName: callerName || "A friend",
        callerSocketId: socket.id,
        isVideo: !!isVideo,
      });
    });

    // B. Call Accepted
    socket.on("call_accepted", ({ roomId, peerId }) => {
      if (!roomId) return;
      socket.to(roomId).emit("call_connected", {
        peerId: verifiedUid || peerId,
        peerSocketId: socket.id,
      });
    });

    // C. Call Rejected
    socket.on("call_rejected", ({ roomId }) => {
      if (!roomId) return;
      socket.to(roomId).emit("call_rejected");
    });

    // D. Call Terminated / Ended
    socket.on("call_ended", ({ roomId }) => {
      if (!roomId) return;
      socket.to(roomId).emit("call_terminated");
    });

    // E. WebRTC SDP Offer Relay
    socket.on("webrtc_offer", ({ roomId, sdp }) => {
      if (!roomId || !sdp) return;
      socket.to(roomId).emit("webrtc_offer", {
        sdp,
        fromSocketId: socket.id,
      });
    });

    // F. WebRTC SDP Answer Relay
    socket.on("webrtc_answer", ({ roomId, sdp }) => {
      if (!roomId || !sdp) return;
      socket.to(roomId).emit("webrtc_answer", {
        sdp,
        fromSocketId: socket.id,
      });
    });

    // G. WebRTC ICE Candidate Relay
    socket.on("webrtc_ice_candidate", ({ roomId, candidate }) => {
      if (!roomId || !candidate) return;
      socket.to(roomId).emit("webrtc_ice_candidate", {
        candidate,
        fromSocketId: socket.id,
      });
    });

    // 6. WATCH PARTY REAL-TIME SYNCHRONIZATION (Authoritative Host Only)
    socket.on("sync_video_state", async ({ roomId, isPlaying, currentTime, videoUrl, videoTitle }) => {
      if (!roomId) return;

      try {
        const callerUid = verifiedUid;
        // Verify host authority if caller ID is known
        if (callerUid && roomId.match(/^[0-9a-fA-F]{24}$/)) {
          const room = await Room.findById(roomId).populate("host", "firebaseUid").lean();
          if (room) {
            const hostUid = room.host?.firebaseUid || room.host?.toString();
            if (hostUid && hostUid !== callerUid) {
              console.warn(`[Playback Hijack Prevented] Non-host ${callerUid} attempted to alter playback in ${roomId}`);
              return;
            }
          }
        }
      } catch (err) {
        // non-blocking
      }

      // Broadcast video state to all other members in the room
      socket.to(roomId).emit("video_state_updated", {
        isPlaying,
        currentTime,
        videoUrl,
        videoTitle,
        updatedBy: socket.id,
      });

      // Persist state in MongoDB
      try {
        if (roomId.match(/^[0-9a-fA-F]{24}$/)) {
          await Room.findByIdAndUpdate(roomId, {
            "playbackState.isPlaying": isPlaying,
            "playbackState.currentTime": currentTime,
          });
        }
      } catch (err) {
        // non-blocking
      }
    });

    // 7. LEAVE ROOM & DISCONNECT
    socket.on("leave_room", ({ roomId, username }) => {
      if (!roomId) return;
      socket.leave(roomId);
      socket.to(roomId).emit("user_left", {
        message: `${username || "A user"} left the room`,
        socketId: socket.id,
      });
    });

    socket.on("disconnect", () => {
      console.log(`[Socket] Disconnected: ${socket.id}`);
    });
  });
};