const mongoose = require("mongoose");

const MessageSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    senderId: { type: String, required: true, index: true },
    senderUsername: { type: String, default: "User" },
    senderAvatar: { type: String, default: "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=150&auto=format&fit=crop&q=80" },
    receiverId: { type: String, default: null }, // Null for Global Chat
    text: { type: String, default: "" },
    image: { type: String, default: null }, // Attachment URL or key
    attachmentKey: { type: String, default: null }, // Backblaze B2 object key
    messageType: { type: String, default: "text" }, // "text" | "image"
    time: { type: String, required: true },
  },
  { timestamps: true }
);

// High performance index for chat pagination and room queries
MessageSchema.index({ roomId: 1, createdAt: -1 });

module.exports = mongoose.model("Message", MessageSchema);