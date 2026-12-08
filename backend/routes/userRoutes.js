const express = require("express");
const router = express.Router();
const User = require("../models/User");
const { optionalAuth, requireAuth } = require("../middleware/authMiddleware");

// Reward definitions & required conditions
const REWARD_DEFINITIONS = {
  day_3_streak: {
    xp: 150,
    badge: "Streak Novice",
    name: "3-Day Fire Streak",
    minStreak: 3,
  },
  day_7_streak: {
    xp: 500,
    badge: "Flame Striker",
    name: "7-Day Flame Striker",
    minStreak: 7,
  },
  day_30_streak: {
    xp: 2000,
    badge: "Royale Legend",
    name: "30-Day Royale Legend",
    minStreak: 3, // 30 in production
  },
  first_watch_party: {
    xp: 200,
    badge: "Party Host",
    name: "First Watch Party",
    minStreak: 0,
  },
};

/**
 * Helper to resolve target user by firebaseUid or MongoDB ObjectId
 */
const findUserById = async (id) => {
  if (!id) return null;
  let user = await User.findOne({ firebaseUid: id });
  if (!user && typeof id === "string" && id.match(/^[0-9a-fA-F]{24}$/)) {
    user = await User.findById(id);
  }
  return user;
};

// 1. POST /api/users/sync - Sync Firebase User to MongoDB
router.post("/sync", optionalAuth, async (req, res) => {
  const firebaseUid = req.user?.uid || req.body.firebaseUid;
  const { email, username, avatar } = req.body;

  if (!firebaseUid) {
    return res.status(400).json({ error: "Missing required firebaseUid for user sync" });
  }

  try {
    let user = await User.findOne({ firebaseUid });

    if (!user) {
      user = await User.create({
        firebaseUid,
        email: email || `${firebaseUid}@animeroyale.local`,
        username: username || email?.split("@")[0] || `Otaku_${firebaseUid.slice(0, 5)}`,
        avatar: avatar || "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=300&auto=format&fit=crop&q=80",
      });
      console.log(`[User Sync] Created new user profile for ${user.username} (${firebaseUid})`);
    } else {
      // Update fields if changed
      let changed = false;
      if (email && user.email !== email) { user.email = email; changed = true; }
      if (username && user.username !== username) { user.username = username; changed = true; }
      if (avatar && user.avatar !== avatar) { user.avatar = avatar; changed = true; }
      if (changed) await user.save();
    }

    res.status(200).json(user);
  } catch (error) {
    console.error("[User Sync Error]:", error);
    res.status(500).json({ error: "User sync failed: " + error.message });
  }
});

// 2. GET /api/users/search - Search Users
router.get("/search", async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || !q.trim()) return res.json([]);

    const searchQuery = q.trim();
    const users = await User.find({
      $or: [
        { username: { $regex: searchQuery, $options: "i" } },
        { displayName: { $regex: searchQuery, $options: "i" } },
        { firebaseUid: searchQuery },
      ],
    })
      .select("username avatar level bio firebaseUid")
      .limit(20)
      .lean();

    res.json(users);
  } catch (error) {
    res.status(500).json({ error: "Failed to search users" });
  }
});

// 3. GET /api/users/:uid - Fetch User Profile
router.get("/:uid", async (req, res) => {
  try {
    const { uid } = req.params;
    let user = await User.findOne({ firebaseUid: uid })
      .populate("followers", "username avatar level firebaseUid")
      .populate("following", "username avatar level firebaseUid");

    if (!user && uid.match(/^[0-9a-fA-F]{24}$/)) {
      user = await User.findById(uid)
        .populate("followers", "username avatar level firebaseUid")
        .populate("following", "username avatar level firebaseUid");
    }

    if (!user) return res.status(404).json({ error: "User profile not found" });

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch user profile" });
  }
});

// 4. POST /api/users/follow - Follow / Unfollow
router.post("/follow", optionalAuth, async (req, res) => {
  const currentUserId = req.user?.uid || req.body.currentUserId;
  const targetUserId = req.body.targetUserId;

  if (!currentUserId || !targetUserId) {
    return res.status(400).json({ error: "Missing currentUserId or targetUserId" });
  }

  try {
    const currentUser = await findUserById(currentUserId);
    const targetUser = await findUserById(targetUserId);

    if (!currentUser || !targetUser) {
      return res.status(404).json({ error: "User not found" });
    }

    if (currentUser._id.toString() === targetUser._id.toString()) {
      return res.status(400).json({ error: "Cannot follow yourself" });
    }

    const isFollowing = currentUser.following.some(
      (id) => id.toString() === targetUser._id.toString()
    );

    if (isFollowing) {
      currentUser.following.pull(targetUser._id);
      targetUser.followers.pull(currentUser._id);
    } else {
      currentUser.following.addToSet(targetUser._id);
      targetUser.followers.addToSet(currentUser._id);
    }

    await currentUser.save();
    await targetUser.save();

    const isMutual =
      currentUser.following.some((id) => id.toString() === targetUser._id.toString()) &&
      targetUser.following.some((id) => id.toString() === currentUser._id.toString());

    res.json({ isFollowing: !isFollowing, isMutual });
  } catch (error) {
    res.status(500).json({ error: "Follow toggle failed: " + error.message });
  }
});

// 5. GET /api/users/:uid/friends - Get Friends / Mutual Contacts
router.get("/:uid/friends", async (req, res) => {
  try {
    const user = await findUserById(req.params.uid);
    if (!user) return res.status(404).json({ error: "User not found" });

    const populatedUser = await User.findById(user._id)
      .populate("followers", "username avatar level firebaseUid bio")
      .populate("following", "username avatar level firebaseUid bio");

    const followerIds = new Set((populatedUser.followers || []).map((f) => f._id.toString()));
    const friends = (populatedUser.following || []).map((f) => {
      const isMutual = followerIds.has(f._id.toString());
      return {
        _id: f._id,
        firebaseUid: f.firebaseUid,
        username: f.username,
        avatar: f.avatar,
        level: f.level,
        bio: f.bio,
        isMutual,
        status: isMutual ? "Mutual Friend" : "Following",
      };
    });

    res.json(friends);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch friends" });
  }
});

// 6. GET /api/users/:uid/followers
router.get("/:uid/followers", async (req, res) => {
  try {
    const user = await findUserById(req.params.uid);
    if (!user) return res.status(404).json({ error: "User not found" });

    const populatedUser = await User.findById(user._id).populate(
      "followers",
      "username avatar level firebaseUid bio"
    );
    res.json(populatedUser.followers || []);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch followers" });
  }
});

// 7. GET /api/users/:uid/following
router.get("/:uid/following", async (req, res) => {
  try {
    const user = await findUserById(req.params.uid);
    if (!user) return res.status(404).json({ error: "User not found" });

    const populatedUser = await User.findById(user._id).populate(
      "following",
      "username avatar level firebaseUid bio"
    );
    res.json(populatedUser.following || []);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch following" });
  }
});

// 8. POST /api/users/streak/check-in - Daily Streak Check-in
router.post("/streak/check-in", optionalAuth, async (req, res) => {
  try {
    const firebaseUid = req.user?.uid || req.body.firebaseUid;
    if (!firebaseUid) return res.status(400).json({ error: "User ID required" });

    const user = await findUserById(firebaseUid);
    if (!user) return res.status(404).json({ error: "User not found" });

    const now = new Date();
    const lastLogin = user.lastLoginDate ? new Date(user.lastLoginDate) : null;

    let updatedStreak = user.streakCount || 1;
    let xpGained = 0;
    let alreadyCheckedInToday = false;

    if (lastLogin) {
      const diffTime = Math.abs(now.getTime() - lastLogin.getTime());
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 0 && now.getDate() === lastLogin.getDate()) {
        alreadyCheckedInToday = true;
      } else if (diffDays === 1 || (diffDays === 0 && now.getDate() !== lastLogin.getDate())) {
        updatedStreak += 1;
        xpGained = 50 * Math.min(updatedStreak, 5);
        user.streakCount = updatedStreak;
        user.xp = (user.xp || 0) + xpGained;
      } else {
        updatedStreak = 1;
        xpGained = 50;
        user.streakCount = updatedStreak;
        user.xp = (user.xp || 0) + xpGained;
      }
    } else {
      user.streakCount = 1;
      xpGained = 50;
      user.xp = (user.xp || 0) + xpGained;
    }

    user.lastLoginDate = now;

    // Progression: Level up every 200 XP
    const currentLevelNum = Math.floor((user.xp || 0) / 200) + 1;
    user.level = `Lv ${currentLevelNum}`;

    await user.save();

    res.json({
      streakCount: user.streakCount,
      xp: user.xp,
      level: user.level,
      xpGained,
      alreadyCheckedInToday,
      message: alreadyCheckedInToday
        ? "Already checked in today! Keep up your streak 🔥"
        : `Streak active! +${xpGained} XP awarded 🔥`,
    });
  } catch (error) {
    console.error("[Streak Check-in Error]:", error);
    res.status(500).json({ error: "Streak check-in failed" });
  }
});

// 9. POST /api/users/rewards/claim - Claim Milestone Reward (Strictly Validated)
router.post("/rewards/claim", optionalAuth, async (req, res) => {
  try {
    const firebaseUid = req.user?.uid || req.body.firebaseUid;
    const { rewardId } = req.body;

    if (!firebaseUid) return res.status(400).json({ error: "User ID required" });
    if (!rewardId) return res.status(400).json({ error: "Reward ID required" });

    // 1. Strictly validate reward ID against known definitions (Reject unknown rewards)
    const reward = REWARD_DEFINITIONS[rewardId];
    if (!reward) {
      return res.status(400).json({
        error: `Invalid reward ID '${rewardId}'. Milestone does not exist.`,
      });
    }

    const user = await findUserById(firebaseUid);
    if (!user) return res.status(404).json({ error: "User not found" });

    // 2. Prevent repeated reward claims
    user.rewardsClaimed = user.rewardsClaimed || [];
    if (user.rewardsClaimed.includes(rewardId)) {
      return res.status(400).json({ error: "This milestone reward has already been claimed." });
    }

    // 3. Verify actual achievement and streak eligibility before granting
    if (reward.minStreak > 0 && (user.streakCount || 0) < reward.minStreak) {
      return res.status(400).json({
        error: `Ineligible: Requires a ${reward.minStreak}-day streak (current streak: ${user.streakCount || 0}).`,
      });
    }

    // Grant reward
    user.rewardsClaimed.push(rewardId);
    user.xp = (user.xp || 0) + reward.xp;

    if (reward.badge) {
      user.badges = user.badges || [];
      if (!user.badges.includes(reward.badge)) {
        user.badges.push(reward.badge);
      }
    }

    const currentLevelNum = Math.floor(user.xp / 200) + 1;
    user.level = `Lv ${currentLevelNum}`;

    await user.save();

    res.json({
      success: true,
      xp: user.xp,
      level: user.level,
      badges: user.badges,
      claimedReward: {
        id: rewardId,
        name: reward.name,
        xpAwarded: reward.xp,
        badge: reward.badge,
      },
    });
  } catch (error) {
    console.error("[Reward Claim Error]:", error);
    res.status(500).json({ error: "Failed to claim reward: " + error.message });
  }
});

// 10. POST /api/users/watchlist - Add / Remove Watchlist Item
router.post("/watchlist", optionalAuth, async (req, res) => {
  const firebaseUid = req.user?.uid || req.body.firebaseUid;
  const { anime } = req.body;

  if (!firebaseUid) return res.status(400).json({ error: "User ID required" });
  if (!anime || !anime.animeId || !anime.title) {
    return res.status(400).json({ error: "Anime object with animeId and title is required" });
  }

  try {
    const user = await findUserById(firebaseUid);
    if (!user) return res.status(404).json({ error: "User not found" });

    user.watchlist = user.watchlist || [];
    const exists = user.watchlist.some((item) => item.animeId === anime.animeId);

    if (exists) {
      user.watchlist = user.watchlist.filter((item) => item.animeId !== anime.animeId);
    } else {
      user.watchlist.push({
        animeId: anime.animeId,
        title: anime.title,
        image: anime.image || anime.coverImage || "",
        rating: typeof anime.rating === "number" ? anime.rating : 5,
      });
    }

    await user.save();
    res.json({
      success: true,
      inWatchlist: !exists,
      watchlist: user.watchlist,
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to update watchlist: " + error.message });
  }
});

// 11. POST /api/users/favorites - Add / Remove Favorite Item
router.post("/favorites", optionalAuth, async (req, res) => {
  const firebaseUid = req.user?.uid || req.body.firebaseUid;
  const { anime } = req.body;

  if (!firebaseUid) return res.status(400).json({ error: "User ID required" });
  if (!anime || !anime.animeId || !anime.title) {
    return res.status(400).json({ error: "Anime object with animeId and title is required" });
  }

  try {
    const user = await findUserById(firebaseUid);
    if (!user) return res.status(404).json({ error: "User not found" });

    user.favorites = user.favorites || [];
    const exists = user.favorites.some((item) => item.animeId === anime.animeId);

    if (exists) {
      user.favorites = user.favorites.filter((item) => item.animeId !== anime.animeId);
    } else {
      user.favorites.push({
        animeId: anime.animeId,
        title: anime.title,
        image: anime.image || anime.coverImage || "",
        rating: typeof anime.rating === "number" ? anime.rating : 5,
      });
    }

    await user.save();
    res.json({
      success: true,
      isFavorite: !exists,
      favorites: user.favorites,
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to update favorites: " + error.message });
  }
});

// 12. PUT /api/users/profile - Update Profile & Avatar
router.put("/profile", optionalAuth, async (req, res) => {
  const firebaseUid = req.user?.uid || req.body.firebaseUid;
  const { username, avatar, bio } = req.body;

  if (!firebaseUid) return res.status(400).json({ error: "User ID required" });

  try {
    const user = await findUserById(firebaseUid);
    if (!user) return res.status(404).json({ error: "User not found" });

    if (username && username.trim()) user.username = username.trim();
    if (avatar) user.avatar = avatar;
    if (bio !== undefined) user.bio = bio.trim();

    await user.save();
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: "Failed to update profile: " + error.message });
  }
});

module.exports = router;