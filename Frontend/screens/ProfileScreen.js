import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "../firebase";
import { fetchUserProfile, followUser } from "../services/api";

export default function ProfileScreen({ route, navigation }) {
  const currentUserId = auth.currentUser?.uid;
  const passedUser = route.params?.user;
  const passedUserId = route.params?.userId || passedUser?.firebaseUid || passedUser?._id;

  const [user, setUser] = useState(passedUser || null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(passedUser?.followers?.length || 0);
  const [followingCount, setFollowingCount] = useState(passedUser?.following?.length || 0);
  const [loading, setLoading] = useState(!passedUser);

  useEffect(() => {
    loadProfile();
  }, [passedUserId]);

  const loadProfile = async () => {
    if (!passedUserId) return;
    try {
      setLoading(true);
      const data = await fetchUserProfile(passedUserId);
      if (data) {
        setUser(data);
        const fCount = Array.isArray(data.followers) ? data.followers.length : (typeof data.followers === "number" ? data.followers : 0);
        const flwCount = Array.isArray(data.following) ? data.following.length : (typeof data.following === "number" ? data.following : 0);
        setFollowerCount(fCount);
        setFollowingCount(flwCount);

        // Check if current logged-in user is following this user
        if (currentUserId && Array.isArray(data.followers)) {
          const isF = data.followers.some(
            (f) => (typeof f === "object" ? f.firebaseUid === currentUserId || f._id === currentUserId : f === currentUserId)
          );
          setIsFollowing(isF);
        }
      }
    } catch (err) {
      console.error("[ProfileScreen] Error loading profile:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFollow = async () => {
    const targetId = user?.firebaseUid || user?._id || passedUserId;
    if (!currentUserId || !targetId) return;

    try {
      const nextFollowState = !isFollowing;
      setIsFollowing(nextFollowState);
      setFollowerCount((prev) => Math.max(0, prev + (nextFollowState ? 1 : -1)));

      const res = await followUser(currentUserId, targetId);
      if (res) {
        setIsFollowing(res.isFollowing);
      }
    } catch (err) {
      console.error("[ProfileScreen] Error toggling follow:", err);
      // Revert optimistic update
      setIsFollowing(!isFollowing);
      setFollowerCount((prev) => Math.max(0, prev + (isFollowing ? 1 : -1)));
    }
  };

  const handleOpenChat = () => {
    const target = user || passedUser;
    if (!target) return;
    navigation.navigate("PrivateChat", {
      user: {
        id: target.firebaseUid || target._id,
        username: target.username,
        avatar: target.avatar,
        level: target.level || "Lv 1",
      },
    });
  };

  if (loading && !user) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#39FF14" />
      </SafeAreaView>
    );
  }

  const profileUser = user || passedUser || {
    username: "@otaku_member",
    name: "Otaku Member",
    level: "Lv 1",
    followers: 0,
    following: 0,
    avatar: "https://via.placeholder.com/150/111111/39FF14?text=User",
    bio: "Living in the hidden leaf village 🍃 | Anime Enthusiast ⚔️",
  };

  const isSelf = currentUserId && (profileUser.firebaseUid === currentUserId || profileUser._id === currentUserId);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={26} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{profileUser.username}</Text>
        <TouchableOpacity>
          <MaterialCommunityIcons name="dots-vertical" size={24} color="#39FF14" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Avatar & Badges */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            <Image 
              source={{ uri: profileUser.avatar || "https://via.placeholder.com/150/111111/39FF14?text=User" }} 
              style={styles.avatar} 
            />
            <View style={styles.levelBadge}>
              <MaterialCommunityIcons name="crown" size={12} color="#8e44ad" />
              <Text style={styles.levelText}>{profileUser.level || "Lv 1"}</Text>
            </View>
          </View>

          <Text style={styles.displayName}>{profileUser.name || profileUser.username}</Text>
          <Text style={styles.bioText}>{profileUser.bio || "Anime Royale Warrior ⚔️"}</Text>
        </View>

        {/* Stats Section */}
        <View style={styles.statsContainer}>
          <TouchableOpacity 
            style={styles.statBox}
            onPress={() => navigation.navigate("FollowersListScreen", { userId: profileUser.firebaseUid || profileUser._id })}
          >
            <Text style={styles.statNumber}>{followerCount}</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity 
            style={styles.statBox}
            onPress={() => navigation.navigate("FollowingListScreen", { userId: profileUser.firebaseUid || profileUser._id })}
          >
            <Text style={styles.statNumber}>{followingCount}</Text>
            <Text style={styles.statLabel}>Following</Text>
          </TouchableOpacity>
        </View>

        {/* Actions (If viewing another user) */}
        {!isSelf && (
          <View style={styles.actionsContainer}>
            <TouchableOpacity 
              style={[styles.actionBtn, isFollowing ? styles.followingBtn : styles.followBtn]}
              onPress={handleToggleFollow}
            >
              <Text style={[styles.actionBtnText, isFollowing && styles.followingBtnText]}>
                {isFollowing ? "FOLLOWING" : "FOLLOW"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.chatBtn} onPress={handleOpenChat}>
              <MaterialCommunityIcons name="chat-processing-outline" size={20} color="#000" />
              <Text style={styles.chatBtnText}>MESSAGE</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Favorite Anime Quick View */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>FAVORITE ANIME</Text>
          <View style={styles.placeholderCard}>
            <MaterialCommunityIcons name="movie-open-outline" size={40} color="#333" />
            <Text style={styles.placeholderText}>
              {profileUser.watchlist && profileUser.watchlist.length > 0 
                ? `${profileUser.watchlist.length} Anime in Watchlist` 
                : "No public favorites shown."}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: { justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#111",
  },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  scrollContent: { padding: 20, alignItems: "center" },
  profileHeader: { alignItems: "center", marginBottom: 25 },
  avatarContainer: { position: "relative", marginBottom: 15 },
  avatar: { width: 90, height: 90, borderRadius: 45, borderWidth: 2, borderColor: "#39FF14" },
  levelBadge: {
    position: "absolute",
    bottom: -5,
    backgroundColor: "#1a1a1a",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#8e44ad",
  },
  levelText: { color: "#8e44ad", fontSize: 10, fontWeight: "bold", marginLeft: 3 },
  displayName: { color: "#fff", fontSize: 20, fontWeight: "bold", marginBottom: 5 },
  bioText: { color: "#777", fontSize: 12, textAlign: "center", paddingHorizontal: 20 },
  
  // Stats
  statsContainer: {
    flexDirection: "row",
    backgroundColor: "#0a0a0a",
    borderRadius: 15,
    paddingVertical: 15,
    width: "100%",
    borderWidth: 1,
    borderColor: "#111",
    marginBottom: 25,
  },
  statBox: { flex: 1, alignItems: "center" },
  statDivider: { width: 1, backgroundColor: "#222" },
  statNumber: { color: "#39FF14", fontSize: 18, fontWeight: "bold" },
  statLabel: { color: "#666", fontSize: 11, marginTop: 3 },

  // Actions
  actionsContainer: { flexDirection: "row", width: "100%", justifyContent: "space-between", marginBottom: 25 },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 25, alignItems: "center", marginRight: 10 },
  followBtn: { backgroundColor: "#39FF14" },
  followingBtn: { backgroundColor: "#111", borderWidth: 1, borderColor: "#39FF14" },
  actionBtnText: { color: "#000", fontWeight: "bold", fontSize: 12 },
  followingBtnText: { color: "#39FF14" },
  chatBtn: { flex: 1, backgroundColor: "#fff", flexDirection: "row", paddingVertical: 12, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  chatBtnText: { color: "#000", fontWeight: "bold", fontSize: 12, marginLeft: 5 },

  // Sections
  sectionContainer: { width: "100%", marginTop: 10 },
  sectionTitle: { color: "#39FF14", fontSize: 12, fontWeight: "bold", letterSpacing: 1, marginBottom: 10 },
  placeholderCard: { backgroundColor: "#0a0a0a", height: 100, borderRadius: 12, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: "#111" },
  placeholderText: { color: "#444", fontSize: 12, marginTop: 8 },
});