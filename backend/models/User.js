const mongoose = require("mongoose");

const AnimeSchema = new mongoose.Schema({
  animeId: { type: String, required: true },
  title: { type: String, required: true },
  image: { type: String },
  rating: { type: Number },
});

const UserSchema = new mongoose.Schema(
  {
    firebaseUid: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true },
    username: { type: String, required: true, index: true },
    displayName: { type: String, default: "" },
    avatar: { type: String, default: "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=150&auto=format&fit=crop&q=80" },
    bio: { type: String, default: "Anime enthusiast ⚔️" },
    level: { type: String, default: "Lv 1" },
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    watchlist: [AnimeSchema],
    favorites: [AnimeSchema],
    streakCount: { type: Number, default: 1 },
    lastLoginDate: { type: Date, default: Date.now },
    xp: { type: Number, default: 100 },
    rewardsClaimed: [{ type: String }],
    badges: [{ type: String, default: "Otaku" }],
  },
  { timestamps: true }
);

UserSchema.index({ xp: -1 });

module.exports = mongoose.model("User", UserSchema);