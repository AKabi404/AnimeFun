import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  Image,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "../firebase";
import { API_BASE_URL } from "../services/api";

export default function FriendsListScreen({ navigation }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("friends"); // 'friends' | 'search'
  
  const [friends, setFriends] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const currentUserId = auth.currentUser?.uid;

  // 1. Load User's Friends/Following List on initial render
  useEffect(() => {
    fetchFriends();
  }, []);

  // 2. Trigger search dynamically as user types
  useEffect(() => {
    if (searchQuery.trim().length > 0) {
      setActiveTab("search");
      handleSearchUsers(searchQuery);
    } else {
      setActiveTab("friends");
      setSearchResults([]);
    }
  }, [searchQuery]);

  const fetchFriends = async () => {
    if (!currentUserId) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/users/${currentUserId}`);
      if (res.ok) {
        const data = await res.json();
        // Assuming following array contains populated user objects
        setFriends(data.following || []);
      }
    } catch (err) {
      console.error("[FriendsList] Error fetching friends:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchUsers = async (query) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/users/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const results = await res.json();
        // Exclude current logged-in user from search results
        setSearchResults(results.filter((u) => u.firebaseUid !== currentUserId));
      }
    } catch (err) {
      console.error("[FriendsList] Error searching users:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleFollowToggle = async (targetUser) => {
    try {
      const res = await fetch(`${API_BASE_URL}/users/follow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentUserId,
          targetUserId: targetUser.firebaseUid || targetUser._id,
        }),
      });

      if (res.ok) {
        // Refresh local state to reflect real-time update
        fetchFriends();
        if (searchQuery) handleSearchUsers(searchQuery);
      }
    } catch (err) {
      console.error("[FriendsList] Error toggling follow status:", err);
    }
  };

  const renderUserCard = ({ item }) => {
    const isFollowing = friends.some(
      (f) => (f.firebaseUid || f._id) === (item.firebaseUid || item._id)
    );

    return (
      <View style={styles.userCard}>
        {/* User Info Section */}
        <TouchableOpacity 
          style={styles.userInfo} 
          onPress={() => navigation.navigate("Profile", { userId: item.firebaseUid || item._id })}
        >
          <Image
            source={{ uri: item.avatar || "https://via.placeholder.com/150" }}
            style={styles.avatar}
          />
          <View style={styles.userMeta}>
            <View style={styles.nameRow}>
              <Text style={styles.username}>{item.username || "Otaku User"}</Text>
              <View style={styles.levelBadge}>
                <Text style={styles.levelText}>{item.level || "Lv 1"}</Text>
              </View>
            </View>
            <Text style={styles.userIdText}>ID: {item.firebaseUid || item._id}</Text>
          </View>
        </TouchableOpacity>

        {/* Action Buttons */}
        <View style={styles.actions}>
          {/* Chat Button */}
          <TouchableOpacity
            style={styles.chatBtn}
            onPress={() =>
              navigation.navigate("PrivateChat", {
                user: {
                  id: item.firebaseUid || item._id,
                  username: item.username,
                  avatar: item.avatar,
                  level: item.level,
                },
              })
            }
          >
            <MaterialCommunityIcons name="message-text-outline" size={18} color="#39FF14" />
          </TouchableOpacity>

          {/* Follow/Unfollow Button */}
          <TouchableOpacity
            style={[styles.followBtn, isFollowing && styles.followingBtn]}
            onPress={() => handleFollowToggle(item)}
          >
            <Text style={[styles.followText, isFollowing && styles.followingText]}>
              {isFollowing ? "Following" : "Follow"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const displayedList = activeTab === "search" ? searchResults : friends;

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={26} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Friends & Search</Text>
      </View>

      {/* SEARCH INPUT */}
      <View style={styles.searchContainer}>
        <MaterialCommunityIcons name="magnify" size={20} color="#555" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by Username or User ID..."
          placeholderTextColor="#555"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery("")}>
            <MaterialCommunityIcons name="close-circle" size={18} color="#555" />
          </TouchableOpacity>
        )}
      </View>

      {/* TAB TITLE */}
      <View style={styles.tabContainer}>
        <Text style={styles.tabText}>
          {activeTab === "search"
            ? `SEARCH RESULTS (${searchResults.length})`
            : `FOLLOWING (${friends.length})`}
        </Text>
      </View>

      {/* FRIENDS / SEARCH LIST */}
      {loading ? (
        <ActivityIndicator size="large" color="#39FF14" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={displayedList}
          keyExtractor={(item) => item.firebaseUid || item._id}
          renderItem={renderUserCard}
          contentContainerStyle={styles.listPadding}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="account-search-outline" size={50} color="#333" />
              <Text style={styles.emptyText}>
                {activeTab === "search" ? "No users match your query." : "You are not following anyone yet."}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#0a0a0a",
    borderBottomWidth: 1,
    borderBottomColor: "#111",
  },
  headerTitle: { color: "white", fontSize: 18, fontWeight: "bold", marginLeft: 15 },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0a0a0a",
    margin: 15,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#1a1a1a",
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, color: "white", fontSize: 14 },
  tabContainer: { paddingHorizontal: 20, marginBottom: 10 },
  tabText: { color: "#39FF14", fontSize: 11, fontWeight: "bold", letterSpacing: 1 },
  listPadding: { paddingHorizontal: 15, paddingBottom: 20 },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0a0a0a",
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#111",
  },
  userInfo: { flexDirection: "row", alignItems: "center", flex: 1 },
  avatar: { width: 45, height: 45, borderRadius: 22.5, borderWidth: 1, borderColor: "#39FF14" },
  userMeta: { marginLeft: 12, flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center" },
  username: { color: "white", fontWeight: "bold", fontSize: 15 },
  levelBadge: { backgroundColor: "#1a1a1a", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, marginLeft: 6 },
  levelText: { color: "#8e44ad", fontSize: 10, fontWeight: "bold" },
  userIdText: { color: "#555", fontSize: 11, marginTop: 2 },
  actions: { flexDirection: "row", alignItems: "center" },
  chatBtn: { backgroundColor: "#111", padding: 8, borderRadius: 8, marginRight: 8, borderWidth: 1, borderColor: "#222" },
  followBtn: { backgroundColor: "#39FF14", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  followingBtn: { backgroundColor: "#151515", borderWidth: 1, borderColor: "#333" },
  followText: { color: "black", fontWeight: "bold", fontSize: 12 },
  followingText: { color: "#888" },
  emptyContainer: { alignItems: "center", justifyContent: "center", marginTop: 60 },
  emptyText: { color: "#555", fontSize: 14, marginTop: 10 },
});