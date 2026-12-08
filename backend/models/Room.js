const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema(
  {
    roomId: {
      type: String,
      sparse: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    isPrivate: {
      type: Boolean,
      default: false,
      index: true,
    },
    passcode: {
      type: String,
      default: null,
    },
    currentVideo: {
      title: { type: String, default: "" },
      videoUrl: { type: String, default: "" },
      episodeNumber: { type: Number, default: 1 },
    },
    playbackState: {
      isPlaying: { type: Boolean, default: false },
      currentTime: { type: Number, default: 0 },
    },
    activeMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    maxCapacity: {
      type: Number,
      default: 10,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

roomSchema.index({ isActive: 1, isPrivate: 1, createdAt: -1 });

module.exports = mongoose.model("Room", roomSchema);