import React, { useState, useEffect } from "react";
import { 
  View, Text, FlatList, TouchableOpacity, StyleSheet, Image, 
  ActivityIndicator, TextInput 
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "../firebase";
import { fetchUserFriends } from "../services/api";

export default function FriendsScreen({ navigation }) {
  const [friends, setFriends] = useState([]);
  const [filteredFriends, setFilteredFriends] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const currentUserId = auth.currentUser?.uid;

  useEffect(() => {
    loadFriends();
  }, [currentUserId]);

  const loadFriends = async () => {
    if (!currentUserId) return;
    try {
      setLoading(true);
      const data = await fetchUserFriends(currentUserId);
      setFriends(data || []);
      setFilteredFriends(data || []);
    } catch (err) {
      console.error("[FriendsScreen] Failed to load friends:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase();
      setFilteredFriends(friends.filter(f => f.username?.toLowerCase().includes(q)));
    } else {
      setFilteredFriends(friends);
    }
  }, [searchQuery, friends]);

  const handleOpenChat = (item) => {
    navigation.navigate("PrivateChat", {
      user: {
        id: item.firebaseUid || item._id,
        username: item.username,
        avatar: item.avatar,
        level: item.level || "Lv 1",
      }
    });
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.topNav}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#39FF14" />
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.findMoreBtn}
          onPress={() => navigation.navigate("FriendsList")}
        >
          <MaterialCommunityIcons name="account-plus" size={18} color="#000" />
          <Text style={styles.findMoreText}>Find More</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.header}>
        <Text style={styles.headerTitle}>YOUR FRIENDS</Text>
        <Text style={styles.subTitle}>CHAT & WATCH PARTIES IN REAL TIME</Text>
      </View>

      {/* Search Input */}
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={20} color="#555" />
        <TextInput
          style={styles.searchInput}
          placeholder="Filter friends..."
          placeholderTextColor="#555"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#39FF14" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredFriends}
          keyExtractor={(item) => item.firebaseUid || item._id}
          contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => (
            <View style={styles.friendItem}>
              <TouchableOpacity 
                style={styles.profileClickArea}
                onPress={() => navigation.navigate("Profile", { user: item })}
              >
                <View style={styles.avatarContainer}>
                  <Image 
                    source={{ uri: item.avatar || "https://via.placeholder.com/150/111111/39FF14?text=User" }} 
                    style={styles.avatar} 
                  />
                  <View style={styles.onlineDot} />
                </View>
                <View style={styles.infoContainer}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Text style={styles.username}>{item.username}</Text>
                    <View style={styles.levelBadge}>
                      <Text style={styles.levelText}>{item.level || "Lv 1"}</Text>
                    </View>
                  </View>
                  <Text style={styles.statsText}>{item.status || "Friend"}</Text>
                </View>
              </TouchableOpacity>

              {/* Action Buttons */}
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.chatActionBtn}
                  onPress={() => handleOpenChat(item)}
                >
                  <MaterialCommunityIcons name="chat-processing" size={20} color="#39FF14" />
                </TouchableOpacity>

                <TouchableOpacity 
                  style={styles.arrowBtn}
                  onPress={() => navigation.navigate("Profile", { user: item })}
                >
                  <MaterialCommunityIcons name="chevron-right" size={22} color="#666" />
                </TouchableOpacity>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="account-group-outline" size={60} color="#222" />
              <Text style={styles.emptyText}>No friends yet.</Text>
              <Text style={styles.emptySubText}>Follow users and when they follow you back, you become friends!</Text>
              <TouchableOpacity
                style={styles.discoverBtn}
                onPress={() => navigation.navigate("FriendsList")}
              >
                <Text style={styles.discoverBtnText}>DISCOVER OTAKU USERS</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingHorizontal: 20 },
  topNav: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 40, marginBottom: 10 },
  backBtn: { padding: 5 },
  findMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#39FF14",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  findMoreText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 11,
    marginLeft: 4,
  },
  header: { alignItems: 'center', marginBottom: 20 },
  headerTitle: { color: '#39FF14', fontSize: 22, fontWeight: 'bold', letterSpacing: 2 },
  subTitle: { color: '#666', fontSize: 10, fontWeight: 'bold', marginTop: 4, letterSpacing: 1 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0a0a0a",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1a1a1a",
    marginBottom: 16,
  },
  searchInput: { flex: 1, color: "#fff", marginLeft: 8, fontSize: 13 },
  friendItem: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#0a0a0a', 
    padding: 12, 
    borderRadius: 15, 
    marginBottom: 10, 
    borderWidth: 1, 
    borderColor: '#111' 
  },
  profileClickArea: { flexDirection: "row", alignItems: "center", flex: 1 },
  avatarContainer: { position: 'relative' },
  avatar: { width: 50, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: '#39FF14' },
  onlineDot: { position: 'absolute', bottom: 2, right: 2, width: 12, height: 12, backgroundColor: '#39FF14', borderRadius: 6, borderWidth: 2, borderColor: '#000' },
  infoContainer: { flex: 1, marginLeft: 15 },
  username: { color: 'white', fontSize: 15, fontWeight: 'bold' },
  levelBadge: { backgroundColor: "#1a1a1a", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, marginLeft: 6 },
  levelText: { color: "#8e44ad", fontSize: 10, fontWeight: "bold" },
  statsText: { color: '#666', fontSize: 11, marginTop: 2 },
  actionRow: { flexDirection: "row", alignItems: "center" },
  chatActionBtn: {
    backgroundColor: "#111",
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
    marginRight: 6,
  },
  arrowBtn: { padding: 4 },
  emptyContainer: { alignItems: "center", marginTop: 60, paddingHorizontal: 20 },
  emptyText: { color: "#fff", fontSize: 16, fontWeight: "bold", marginTop: 15 },
  emptySubText: { color: "#666", fontSize: 12, textAlign: "center", marginTop: 6, lineHeight: 18 },
  discoverBtn: {
    backgroundColor: "#39FF14",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 20,
  },
  discoverBtnText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 12,
  },
});

