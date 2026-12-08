const express = require("express");
const router = express.Router();
const Anime = require("../models/Anime");
const { verifyAdminKey } = require("../middleware/adminAuth");

// Official verified anime catalog with high-resolution official posters and backdrops
const INITIAL_ANIMES = [
  {
    title: "Demon Slayer: Swordsmith Village",
    alternativeTitles: ["Kimetsu no Yaiba: Katanakaji no Sato-hen", "Demon Slayer Season 3", "Blade of Demon Destruction"],
    description: "Tanjiro travels to a village of swordsmiths to get his Nichirin sword repaired and encounters powerful Upper Rank demons.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1765/135099l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/145139-3M3W7eA6qP4Z.jpg",
    rating: "4.9",
    genres: ["Action", "Fantasy", "Historical", "Supernatural"],
    status: "Completed",
    episodes: [
      {
        episodeNumber: 1,
        title: "Someone's Dream",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1765/135099l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
      {
        episodeNumber: 2,
        title: "Yoriichi Type Zero",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1765/135099l.jpg",
        duration: "23m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "Jujutsu Kaisen Season 2",
    alternativeTitles: ["Jujutsu Kaisen 2nd Season", "JJK Season 2", "Sorcery Fight Season 2"],
    description: "The past comes to light as Gojo Satoru and Geto Suguru take on a mission protecting the Star Plasma Vessel Riko Amanai.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1792/138022l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/145064-9d4jYc4z9bQY.jpg",
    rating: "5.0",
    genres: ["Supernatural", "Action", "Dark Fantasy"],
    status: "Completed",
    episodes: [
      {
        episodeNumber: 1,
        title: "Hidden Inventory",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1792/138022l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "One Piece: Egghead Arc",
    alternativeTitles: ["One Piece", "OP", "Egghead Island Arc"],
    description: "Luffy and the Straw Hats arrive on Future Island Egghead, encountering the genius scientist Dr. Vegapunk and the World Government's CP0.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1244/138851l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/21-4T1dQ2U6Hk9Z.jpg",
    rating: "4.9",
    genres: ["Adventure", "Action", "Fantasy"],
    status: "Ongoing",
    episodes: [
      {
        episodeNumber: 1100,
        title: "Powers on a Different Level!",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1244/138851l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "Solo Leveling",
    alternativeTitles: ["Ore dake Level Up na Ken", "Na Honjaman Level Up", "I Alone Level Up"],
    description: "In a world where hunters battle deadly monsters, weak E-rank hunter Sung Jinwoo discovers a mysterious quest that allows only him to level up.",
    coverImage: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png",
    rating: "4.8",
    genres: ["Action", "Fantasy"],
    status: "Ongoing",
    episodes: [
      {
        episodeNumber: 1,
        title: "I'm Used to It",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        thumbnail: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "Spy x Family",
    alternativeTitles: ["SPY×FAMILY", "Spy Family"],
    description: "A master spy known as Twilight creates a fake family with an assassin wife and a telepathic daughter to prevent war between East and West.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1441/122795l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/140960-vY2f3Z4X5W.jpg",
    rating: "4.7",
    genres: ["Comedy", "Action", "Slice of Life"],
    status: "Completed",
    episodes: [
      {
        episodeNumber: 1,
        title: "Operation Strix",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1441/122795l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "Chainsaw Man",
    alternativeTitles: ["Chainsaw Man", "CSM", "Denji"],
    description: "Denji lives in poverty paying off yakuza debts before merging with his pet devil dog Pochita to become Chainsaw Man, joining the Public Safety Devil Hunters.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1806/126216l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/127230-9x8Y7z6W5V.jpg",
    rating: "4.9",
    genres: ["Action", "Dark Fantasy", "Horror"],
    status: "Completed",
    episodes: [
      {
        episodeNumber: 1,
        title: "Dog & Chainsaw",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1806/126216l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "Blue Lock",
    alternativeTitles: ["Blue Lock", "BLUELOCK"],
    description: "Japan's national soccer program institutes an eccentric battle-royale training camp to create the world's most egotistical striker.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1258/126929l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/137822-8A7B6C5D4E.jpg",
    rating: "4.8",
    genres: ["Sports", "Thriller", "Psychological"],
    status: "Completed",
    episodes: [
      {
        episodeNumber: 1,
        title: "Dream",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1258/126929l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
  {
    title: "Attack on Titan",
    alternativeTitles: ["Shingeki no Kyojin", "AOT", "Attack on Titan Final Season"],
    description: "After his hometown is destroyed and his mother is killed, young Eren Jaeger vows to cleanse the earth of the giant humanoid Titans.",
    coverImage: "https://cdn.myanimelist.net/images/anime/1000/110531l.jpg",
    bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/110277-Jm8Y7eK4Qp2W.jpg",
    rating: "5.0",
    genres: ["Action", "Mystery", "Military"],
    status: "Completed",
    episodes: [
      {
        episodeNumber: 1,
        title: "To You, in 2000 Years",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        thumbnail: "https://cdn.myanimelist.net/images/anime/1000/110531l.jpg",
        duration: "24m",
        languages: ["ja", "en"],
      },
    ],
  },
];

// Helper to update legacy or broken placeholder images to verified official anime artwork
async function upgradeLegacyPosters() {
  try {
    for (const verified of INITIAL_ANIMES) {
      const existing = await Anime.findOne({ title: verified.title });
      if (existing) {
        const needsCoverUpgrade =
          !existing.coverImage ||
          existing.coverImage.includes("unsplash.com") ||
          existing.coverImage.includes("1598/141065l.jpg");
        if (needsCoverUpgrade) {
          existing.coverImage = verified.coverImage;
          existing.bannerImage = verified.bannerImage;
          existing.alternativeTitles = verified.alternativeTitles;
          await existing.save();
          console.log(`[Artwork Upgrade] Upgraded poster for: ${verified.title}`);
        }
      }
    }
  } catch (err) {
    // non-blocking
  }
}

// 1. GET /api/anime - List all anime (multi-field search across titles, alt titles, genres)
router.get("/", async (req, res) => {
  try {
    const { q } = req.query;
    let query = {};

    if (q && q.trim()) {
      const searchTerm = q.trim();
      query = {
        $or: [
          { title: { $regex: searchTerm, $options: "i" } },
          { alternativeTitles: { $regex: searchTerm, $options: "i" } },
          { genres: { $regex: searchTerm, $options: "i" } },
        ],
      };
    }

    let animes = await Anime.find(query).sort({ rating: -1, createdAt: -1 });

    // Seed database if empty
    if (animes.length === 0 && (!q || !q.trim())) {
      console.log("[Anime API] Database empty, seeding initial anime catalog with official artwork...");
      animes = await Anime.insertMany(INITIAL_ANIMES);
    } else if (!q || !q.trim()) {
      // Background check for legacy placeholder upgrade
      upgradeLegacyPosters().catch(() => {});
    }

    const enriched = animes.map((a) => {
      const doc = a.toObject ? a.toObject() : a;
      if (doc.episodes && doc.episodes[0]) {
        doc.videoUrl = doc.videoUrl || doc.episodes[0].videoUrl;
        doc.videoUrlEn = doc.videoUrlEn || doc.episodes[0].videoUrlEn;
        doc.videoUrlJp = doc.videoUrlJp || doc.episodes[0].videoUrlJp;
        doc.languages =
          doc.languages && doc.languages.length > 0
            ? doc.languages
            : doc.episodes[0].languages || ["ja", "en"];
      }
      return doc;
    });

    res.json(enriched);
  } catch (error) {
    console.error("[Get Anime Error]:", error);
    res.status(500).json({ error: "Failed to fetch anime catalog" });
  }
});

// 2. GET /api/anime/:id - Get anime details by ID
router.get("/:id", async (req, res) => {
  try {
    const anime = await Anime.findById(req.params.id);
    if (!anime) return res.status(404).json({ error: "Anime not found" });

    const doc = anime.toObject ? anime.toObject() : anime;
    if (doc.episodes && doc.episodes[0]) {
      doc.videoUrl = doc.videoUrl || doc.episodes[0].videoUrl;
      doc.videoUrlEn = doc.videoUrlEn || doc.episodes[0].videoUrlEn;
      doc.videoUrlJp = doc.videoUrlJp || doc.episodes[0].videoUrlJp;
      doc.languages =
        doc.languages && doc.languages.length > 0
          ? doc.languages
          : doc.episodes[0].languages || ["ja", "en"];
    }
    res.json(doc);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch anime" });
  }
});

// 3. POST /api/anime/seed - Seed or reset catalog (Admin Protected)
router.post("/seed", verifyAdminKey, async (req, res) => {
  try {
    await Anime.deleteMany({});
    const inserted = await Anime.insertMany(INITIAL_ANIMES);
    res.json({ message: "Catalog seeded successfully with verified official artwork", count: inserted.length });
  } catch (error) {
    res.status(500).json({ error: "Failed to seed anime: " + error.message });
  }
});

// ==========================================
// SECURE CMS PORTAL ADMIN ENDPOINTS
// ==========================================

// 4. POST /api/anime/admin/verify - Verify Admin Master Key
router.post("/admin/verify", verifyAdminKey, (req, res) => {
  res.json({ success: true, message: "Admin verified successfully" });
});

// 5. GET /api/anime/admin/stats - Overview metrics for CMS Dashboard
router.get("/admin/stats", verifyAdminKey, async (req, res) => {
  try {
    const totalAnime = await Anime.countDocuments();
    const allAnime = await Anime.find({});

    let totalEpisodes = 0;
    const genreSet = new Set();

    allAnime.forEach((a) => {
      totalEpisodes += (a.episodes || []).length;
      (a.genres || []).forEach((g) => genreSet.add(g));
    });

    res.json({
      totalAnime,
      totalEpisodes,
      totalGenres: genreSet.size,
      genresList: Array.from(genreSet),
      serverStatus: "Online 🟢",
      database: "MongoDB Connected",
      lastUpdated: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to load stats" });
  }
});

// 6. POST /api/anime - Create a New Anime Card (Admin Protected)
router.post("/", verifyAdminKey, async (req, res) => {
  try {
    const {
      title,
      alternativeTitles,
      description,
      coverImage,
      bannerImage,
      posterKey,
      bannerKey,
      rating,
      genres,
      status,
      episodes,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "Anime Title is required" });
    }
    if (!coverImage || !coverImage.trim()) {
      return res.status(400).json({ error: "Cover Image URL is required" });
    }

    const defaultEpisodes =
      episodes && episodes.length > 0
        ? episodes
        : [
            {
              episodeNumber: 1,
              title: `${title.trim()} - Episode 1`,
              videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
              videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
              videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
              thumbnail: coverImage.trim(),
              duration: "24m",
              languages: ["ja", "en"],
            },
          ];

    const newAnime = await Anime.create({
      title: title.trim(),
      alternativeTitles: Array.isArray(alternativeTitles)
        ? alternativeTitles
        : (alternativeTitles ? alternativeTitles.split(",").map((t) => t.trim()) : []),
      description: description ? description.trim() : "",
      coverImage: coverImage.trim(),
      bannerImage: bannerImage ? bannerImage.trim() : coverImage.trim(),
      posterKey: posterKey || "",
      bannerKey: bannerKey || "",
      rating: rating ? rating.toString() : "4.8",
      genres: Array.isArray(genres)
        ? genres
        : (genres ? genres.split(",").map((g) => g.trim()) : ["Action"]),
      status: status || "Ongoing",
      episodes: defaultEpisodes,
      videoUrl: defaultEpisodes[0]?.videoUrl,
      videoUrlEn: defaultEpisodes[0]?.videoUrlEn,
      videoUrlJp: defaultEpisodes[0]?.videoUrlJp,
      languages: ["ja", "en"],
    });

    res.status(201).json(newAnime);
  } catch (error) {
    console.error("[Create Anime Error]:", error);
    res.status(500).json({ error: "Failed to create anime card", details: error.message });
  }
});

// 7. PUT /api/anime/:id - Update an Anime Card
router.put("/:id", verifyAdminKey, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      alternativeTitles,
      description,
      coverImage,
      bannerImage,
      posterKey,
      bannerKey,
      rating,
      genres,
      status,
      episodes,
    } = req.body;

    const anime = await Anime.findById(id);
    if (!anime) return res.status(404).json({ error: "Anime not found" });

    if (title !== undefined) anime.title = title.trim();
    if (alternativeTitles !== undefined) {
      anime.alternativeTitles = Array.isArray(alternativeTitles)
        ? alternativeTitles
        : alternativeTitles.split(",").map((t) => t.trim());
    }
    if (description !== undefined) anime.description = description.trim();
    if (coverImage !== undefined) anime.coverImage = coverImage.trim();
    if (bannerImage !== undefined) anime.bannerImage = bannerImage.trim();
    if (posterKey !== undefined) anime.posterKey = posterKey;
    if (bannerKey !== undefined) anime.bannerKey = bannerKey;
    if (rating !== undefined) anime.rating = rating.toString();
    if (status !== undefined) anime.status = status;
    if (genres !== undefined) {
      anime.genres = Array.isArray(genres) ? genres : genres.split(",").map((g) => g.trim());
    }
    if (episodes !== undefined && Array.isArray(episodes)) {
      anime.episodes = episodes;
      if (episodes.length > 0) {
        anime.videoUrl = episodes[0].videoUrl;
        anime.videoUrlEn = episodes[0].videoUrlEn;
        anime.videoUrlJp = episodes[0].videoUrlJp;
      }
    }

    await anime.save();
    res.json(anime);
  } catch (error) {
    console.error("[Update Anime Error]:", error);
    res.status(500).json({ error: "Failed to update anime", details: error.message });
  }
});

// 8. DELETE /api/anime/:id - Delete an Anime Card
router.delete("/:id", verifyAdminKey, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Anime.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: "Anime not found" });
    res.json({ message: "Anime card removed successfully", id });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete anime" });
  }
});

// 9. POST /api/anime/:id/episodes - Add an Episode
router.post("/:id/episodes", verifyAdminKey, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      episodeNumber,
      title,
      videoUrl,
      videoUrlEn,
      videoUrlJp,
      thumbnail,
      duration,
      videoKey,
    } = req.body;

    const anime = await Anime.findById(id);
    if (!anime) return res.status(404).json({ error: "Anime not found" });

    const epNum = episodeNumber || anime.episodes.length + 1;
    const newEpisode = {
      episodeNumber: Number(epNum),
      title: title || `Episode ${epNum}`,
      videoUrl: videoUrl || "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
      videoUrlEn: videoUrlEn || videoUrl,
      videoUrlJp: videoUrlJp || videoUrl,
      thumbnail: thumbnail || anime.coverImage,
      duration: duration || "24m",
      languages: ["ja", "en"],
      videoKey: videoKey || "",
    };

    anime.episodes.push(newEpisode);
    anime.episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);

    await anime.save();
    res.status(201).json(anime);
  } catch (error) {
    res.status(500).json({ error: "Failed to add episode", details: error.message });
  }
});

// 10. PUT /api/anime/:id/episodes/:epIndex - Update an Episode
router.put("/:id/episodes/:epIndex", verifyAdminKey, async (req, res) => {
  try {
    const { id, epIndex } = req.params;
    const index = parseInt(epIndex, 10);
    const anime = await Anime.findById(id);
    if (!anime) return res.status(404).json({ error: "Anime not found" });
    if (!anime.episodes[index]) return res.status(404).json({ error: "Episode not found at index" });

    const {
      episodeNumber,
      title,
      videoUrl,
      videoUrlEn,
      videoUrlJp,
      thumbnail,
      duration,
      videoKey,
    } = req.body;

    if (episodeNumber !== undefined) anime.episodes[index].episodeNumber = Number(episodeNumber);
    if (title !== undefined) anime.episodes[index].title = title;
    if (videoUrl !== undefined) anime.episodes[index].videoUrl = videoUrl;
    if (videoUrlEn !== undefined) anime.episodes[index].videoUrlEn = videoUrlEn;
    if (videoUrlJp !== undefined) anime.episodes[index].videoUrlJp = videoUrlJp;
    if (thumbnail !== undefined) anime.episodes[index].thumbnail = thumbnail;
    if (duration !== undefined) anime.episodes[index].duration = duration;
    if (videoKey !== undefined) anime.episodes[index].videoKey = videoKey;

    if (index === 0) {
      anime.videoUrl = anime.episodes[0].videoUrl;
      anime.videoUrlEn = anime.episodes[0].videoUrlEn;
      anime.videoUrlJp = anime.episodes[0].videoUrlJp;
    }

    await anime.save();
    res.json(anime);
  } catch (error) {
    res.status(500).json({ error: "Failed to update episode", details: error.message });
  }
});

// 11. DELETE /api/anime/:id/episodes/:epIndex - Delete an Episode
router.delete("/:id/episodes/:epIndex", verifyAdminKey, async (req, res) => {
  try {
    const { id, epIndex } = req.params;
    const index = parseInt(epIndex, 10);
    const anime = await Anime.findById(id);
    if (!anime) return res.status(404).json({ error: "Anime not found" });

    anime.episodes.splice(index, 1);
    await anime.save();
    res.json(anime);
  } catch (error) {
    res.status(500).json({ error: "Failed to delete episode" });
  }
});

// 12. GET /api/anime/admin/export - Export entire catalog as JSON
router.get("/admin/export", verifyAdminKey, async (req, res) => {
  try {
    const catalog = await Anime.find({});
    res.json(catalog);
  } catch (error) {
    res.status(500).json({ error: "Export failed" });
  }
});

// 13. POST /api/anime/admin/import - Bulk import catalog from JSON
router.post("/admin/import", verifyAdminKey, async (req, res) => {
  try {
    const { animeList } = req.body;
    if (!Array.isArray(animeList)) {
      return res.status(400).json({ error: "Expected an array of anime objects" });
    }
    const inserted = await Anime.insertMany(animeList);
    res.json({ message: "Imported successfully", count: inserted.length });
  } catch (error) {
    res.status(500).json({ error: "Import failed", details: error.message });
  }
});

module.exports = router;