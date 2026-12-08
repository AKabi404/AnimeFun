const mongoose = require("mongoose");

const EpisodeSchema = new mongoose.Schema({
  episodeNumber: { type: Number, required: true },
  title: { type: String, required: true },
  videoUrl: { type: String, required: true },
  videoUrlEn: { type: String, default: "" },
  videoUrlJp: { type: String, default: "" },
  thumbnail: { type: String, default: "" },
  duration: { type: String, default: "24m" },
  languages: [{ type: String, default: "ja" }],
  videoKey: { type: String, default: "" }, // Backblaze B2 object key
});

const AnimeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, index: true },
    alternativeTitles: [{ type: String, trim: true }],
    description: { type: String, default: "" },
    coverImage: { type: String, required: true },
    bannerImage: { type: String, default: "" },
    posterKey: { type: String, default: "" }, // Backblaze B2 object key
    bannerKey: { type: String, default: "" }, // Backblaze B2 object key
    rating: { type: String, default: "4.8" },
    genres: [{ type: String, trim: true, index: true }],
    status: { type: String, default: "Ongoing" },
    videoUrl: { type: String, default: "" },
    videoUrlEn: { type: String, default: "" },
    videoUrlJp: { type: String, default: "" },
    languages: [{ type: String, default: "ja" }],
    episodes: [EpisodeSchema],
  },
  { timestamps: true }
);

// Search and performance indexes
AnimeSchema.index({ title: "text", alternativeTitles: "text", genres: "text" });
AnimeSchema.index({ rating: -1, createdAt: -1 });

module.exports = mongoose.model("Anime", AnimeSchema);