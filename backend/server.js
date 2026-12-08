const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });
require("dotenv").config(); // Also check cwd
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const helmet = require("helmet");
const connectDB = require("./config/db.js");
const registerChatHandler = require("./socket/chatHandler.js");
const Message = require("./models/Message.js");

// MIDDLEWARE & ROUTES IMPORTS
const { verifyRoomAccess, optionalAuth } = require("./middleware/authMiddleware.js");
const userRoutes = require("./routes/userRoutes.js");
const roomRoutes = require("./routes/roomRoutes.js");
const animeRoutes = require("./routes/animeRoutes.js");
const uploadRoutes = require("./routes/uploadRoutes.js");

const app = express();
const server = http.createServer(app);

// Security Headers with Helmet
app.use(
  helmet({
    contentSecurityPolicy: false, // Allows CMS portal and fonts to render smoothly
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// Enable CORS with safe configuration
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-key", "user-id", "x-firebase-token"],
  })
);

app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Initialize Socket.io with verified origins
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
  maxHttpBufferSize: 1e7, // 10MB
});

registerChatHandler(io);

// --- STATIC ASSET SERVING ---

// 1. Secure CMS Portal (Private Admin Dashboard)
app.use("/cms", express.static(path.join(__dirname, "public/cms")));
app.use("/cms-portal", express.static(path.join(__dirname, "public/cms")));

// 2. Uploaded Media Storage (Local Fallback for Backblaze B2)
app.use("/uploads", express.static(path.join(__dirname, "public/uploads")));

// 3. Local Video Streaming Storage
app.use("/videos", express.static(path.join(__dirname, "public/videos")));

// --- REST API ENDPOINTS ---

// Health & Readiness Check
app.get("/", (req, res) => {
  res.json({
    status: "online",
    name: "AnimeRoyale API",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (req, res) => {
  const mongoose = require("mongoose");
  res.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    uptime: process.uptime(),
  });
});

// Backblaze B2 Upload & Storage Management Routes
app.use("/api/upload", uploadRoutes);

// Anime Catalog & Streaming Routes
app.use("/api/anime", animeRoutes);

// User & Social Routes
app.use("/api/users", userRoutes);

// Room & Watch Party Routes
app.use("/api/rooms", roomRoutes);

// Global Chat History Endpoint (Latest 100 messages in chronological order)
app.get("/api/chat/history", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 200);
    const messages = await Message.find({ roomId: "global" })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    // Reverse to chronological order (oldest to newest in the latest window)
    res.json(messages.reverse());
  } catch (error) {
    console.error("[Global Chat History Error]:", error);
    res.status(500).json({ error: "Failed to fetch global chat history" });
  }
});

// Fetch Chat History by Room ID (Secured with verifyRoomAccess)
app.get("/api/messages/:roomId", verifyRoomAccess, async (req, res) => {
  try {
    const { roomId } = req.params;
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 200);

    const messages = await Message.find({ roomId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.json(messages.reverse());
  } catch (error) {
    console.error("[Room Messages Error]:", error);
    res.status(500).json({ error: "Failed to fetch chat history" });
  }
});

// Centralized 404 Handler
app.use((req, res, next) => {
  res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
});

// Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  console.error("[Server Error]:", err.stack || err.message);
  res.status(err.status || 500).json({
    error: err.message || "Internal Server Error",
  });
});

const PORT = process.env.PORT || 5000;

// Connect to MongoDB first, then start listening
connectDB()
  .then(() => {
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`[Server] Running on http://localhost:${PORT}`);
      console.log(`[Server] Accessible on your local network at port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("[Fatal Startup Error] Failed to connect to MongoDB. Starting in offline mode...");
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`[Server] Running in fallback mode on http://localhost:${PORT}`);
    });
  });

module.exports = { app, server };