import { Platform } from "react-native";
import { auth } from "../firebase";

/**
 * Configurable API Base URL Resolution
 * 1. Checks process.env.EXPO_PUBLIC_API_URL
 * 2. On Web: detects window.location or localhost:5000
 * 3. On Native: uses configured URL or emulator localhost
 */
const resolveApiBaseUrl = () => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, "");
  }

  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.location && window.location.port === "5000") {
      return `${window.location.origin}/api`;
    }
    return "http://localhost:5000/api";
  }

  // Android emulator uses 10.0.2.2 to access host machine; physical devices can set EXPO_PUBLIC_API_URL
  return Platform.OS === "android" ? "http://10.0.2.2:5000/api" : "http://localhost:5000/api";
};

export const API_BASE_URL = resolveApiBaseUrl();
console.log("[AnimeRoyale API] Connected to:", API_BASE_URL);

/**
 * Universal API fetch helper with automatic Firebase token injection,
 * timeout handling, and standard error normalization.
 */
async function apiFetch(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 15000);

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  // Inject Firebase Auth token if user is signed in
  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken(false);
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }
  } catch (err) {
    // Non-blocking token fetch
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMsg = data?.error || "Unable to complete this request right now. Please try again.";
      throw new Error(errorMsg);
    }

    return data;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === "AbortError") {
      throw new Error("Network request timed out. Please check your connection.");
    }
    throw error;
  }
}

// 1. Sync Firebase authenticated user with MongoDB
export const syncUserWithBackend = async (firebaseUser) => {
  if (!firebaseUser) return null;

  try {
    return await apiFetch("/users/sync", {
      method: "POST",
      body: JSON.stringify({
        firebaseUid: firebaseUser.uid,
        email: firebaseUser.email,
        username: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "AnimeFan",
        avatar: firebaseUser.photoURL || "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=150&auto=format&fit=crop&q=80",
      }),
    });
  } catch (error) {
    console.error("[Backend Sync Error]:", error.message);
    return null;
  }
};

// ==========================================
// WATCH ROOM API HELPERS
// ==========================================

export const fetchActiveRooms = async () => {
  try {
    return await apiFetch("/rooms");
  } catch (error) {
    return [];
  }
};

export const createWatchRoom = async (roomData) => {
  return await apiFetch("/rooms/create", {
    method: "POST",
    body: JSON.stringify(roomData),
  });
};

export const joinWatchRoom = async (roomId, passcode, userId) => {
  return await apiFetch("/rooms/join", {
    method: "POST",
    body: JSON.stringify({ roomId, passcode, userId }),
  });
};

export const fetchWatchRoom = async (roomId) => {
  return await apiFetch(`/rooms/${roomId}`);
};

export const updateWatchRoomState = async (roomId, state) => {
  try {
    return await apiFetch(`/rooms/${roomId}/state`, {
      method: "POST",
      body: JSON.stringify(state),
    });
  } catch (error) {
    console.error("[Update Room State Error]:", error.message);
  }
};

// ==========================================
// ANIME CATALOG API HELPERS
// ==========================================

export const fetchAnimeCatalog = async (search = "") => {
  try {
    const endpoint = search.trim()
      ? `/anime?q=${encodeURIComponent(search.trim())}`
      : "/anime";
    return await apiFetch(endpoint);
  } catch (error) {
    console.error("[Fetch Anime Error]:", error.message);
    return [];
  }
};

export const fetchAnimeById = async (id) => {
  try {
    return await apiFetch(`/anime/${id}`);
  } catch (error) {
    console.error("[Fetch Anime Details Error]:", error.message);
    return null;
  }
};

// ==========================================
// SOCIAL & FRIENDS API HELPERS
// ==========================================

export const fetchUserFriends = async (uid) => {
  try {
    return await apiFetch(`/users/${uid}/friends`);
  } catch (error) {
    return [];
  }
};

export const fetchUserFollowers = async (uid) => {
  try {
    return await apiFetch(`/users/${uid}/followers`);
  } catch (error) {
    return [];
  }
};

export const fetchUserFollowing = async (uid) => {
  try {
    return await apiFetch(`/users/${uid}/following`);
  } catch (error) {
    return [];
  }
};

export const fetchUserProfile = async (uid) => {
  try {
    return await apiFetch(`/users/${uid}`);
  } catch (error) {
    return null;
  }
};

export const followUser = async (currentUserId, targetUserId) => {
  try {
    return await apiFetch("/users/follow", {
      method: "POST",
      body: JSON.stringify({ currentUserId, targetUserId }),
    });
  } catch (error) {
    console.error("[Follow User Error]:", error.message);
    return null;
  }
};

// ==========================================
// STREAKS & REWARDS API HELPERS
// ==========================================

export const checkInStreak = async (firebaseUid) => {
  try {
    return await apiFetch("/users/streak/check-in", {
      method: "POST",
      body: JSON.stringify({ firebaseUid }),
    });
  } catch (error) {
    console.error("[Streak Check-in Error]:", error.message);
    return null;
  }
};

export const claimMilestoneReward = async (firebaseUid, rewardId) => {
  try {
    return await apiFetch("/users/rewards/claim", {
      method: "POST",
      body: JSON.stringify({ firebaseUid, rewardId }),
    });
  } catch (error) {
    console.error("[Claim Reward Error]:", error.message);
    return null;
  }
};

// ==========================================
// CHAT HISTORY API HELPERS
// ==========================================

export const fetchGlobalChatHistory = async () => {
  try {
    return await apiFetch("/chat/history");
  } catch (error) {
    return [];
  }
};

export const fetchPrivateChatHistory = async (roomId, currentUserId) => {
  try {
    return await apiFetch(`/messages/${roomId}`, {
      headers: { "user-id": currentUserId },
    });
  } catch (error) {
    return [];
  }
};

// ==========================================
// FAVORITES & PROFILE HELPERS
// ==========================================

export const toggleFavoriteAnime = async (firebaseUid, anime) => {
  try {
    return await apiFetch("/users/favorites", {
      method: "POST",
      body: JSON.stringify({ firebaseUid, anime }),
    });
  } catch (error) {
    console.error("[Toggle Favorite Error]:", error.message);
    return null;
  }
};

export const updateUserProfileData = async (firebaseUid, { username, avatar, bio }) => {
  try {
    return await apiFetch("/users/profile", {
      method: "PUT",
      body: JSON.stringify({ firebaseUid, username, avatar, bio }),
    });
  } catch (error) {
    console.error("[Update Profile Error]:", error.message);
    return null;
  }
};

// ==========================================
// BACKBLAZE B2 UPLOAD HELPER
// ==========================================

export const uploadMediaAsset = async (formData, isVideo = false) => {
  const url = `${API_BASE_URL}/upload/${isVideo ? "video" : "image"}`;
  const response = await fetch(url, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || "Failed to upload asset");
  }

  return data;
};