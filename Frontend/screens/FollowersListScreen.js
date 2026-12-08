import React, { useState, useEffect } from "react";
import { 
  View, 
  Text, 
  FlatList, 
  TouchableOpacity, 
  StyleSheet, 
  Image, 
  ActivityIndicator 
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "../firebase";
import { fetchUserFollowers, fetchUserProfile, followUser } from "../services/api";

export default function FollowersListScreen({ route, navigation }) {
  const currentUserId = auth.currentUser?.uid;
  const targetUserId = route.params?.userId || currentUserId;

  const [followers, setFollowers] = useState([]);
  const [myFollowingIds, setMyFollowingIds] = useState(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFollowers();
  }, [targetUserId]);

  const loadFollowers = async () => {
    if (!targetUserId) return;
    try {
      setLoading(true);
      const data = await fetchUserFollowers(targetUserId);
      setFollowers(data || []);

      // If current user is logged in, fetch their following list to show accurate "Follow Back" vs "Following"
      if (currentUserId) {
        const myProfile = await fetchUserProfile(currentUserId);
        if (myProfile && myProfile.following) {
          const ids = new Set(
            myProfile.following.map((u) => (typeof u === "object" ? u.firebaseUid || u._id : u))
          );
          setMyFollowingIds(ids);
        }
      }
    } catch (err) {
      console.error("[FollowersListScreen] Error loading followers:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleFollowToggle = async (item) => {
    const targetId = item.firebaseUid || item._id;
    if (!currentUserId || !targetId) return;

    try {
      const res = await followUser(currentUserId, targetId);
      if (res) {
        setMyFollowingIds((prev) => {
          const updated = new Set(prev);
          if (res.isFollowing) {
            updated.add(targetId);
            if (item._id) updated.add(item._id);
          } else {
            updated.delete(targetId);
            if (item._id) updated.delete(item._id);
          }
          return updated;
        });
      }
    } catch (err) {
      console.error("[FollowersListScreen] Error toggling follow:", err);
    }
  };

  const renderFollowerItem = ({ item }) => {
    const targetId = item.firebaseUid || item._id;
    const isSelf = targetId === currentUserId;
    const isFollowing = myFollowingIds.has(targetId) || (item._id && myFollowingIds.has(item._id));

    return (
      <View style={styles.followerCard}>
        <TouchableOpacity 
          style={styles.profileTouch}
          onPress={() => navigation.navigate("Profile", { user: item })}
        >
          <Image 
            source={{ uri: item.avatar || "https://via.placeholder.com/150/111111/39FF14?text=User" }} 
            style={styles.avatar} 
          />
          <View style={styles.info}>
            <Text style={styles.username}>{item.username || "Anime Fan"}</Text>
            <Text style={styles.status}>
              {item.level ? `${item.level} • Following you` : "Following you"}
            </Text>
          </View>
        </TouchableOpacity>

        {!isSelf && (
          <TouchableOpacity 
            style={[styles.followBtn, isFollowing && styles.followingBtn]}
            onPress={() => handleFollowToggle(item)}
          >
            <Text style={[styles.followBtnText, isFollowing && styles.followingBtnText]}>
              {isFollowing ? "Following" : "Follow Back"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header with Back Button */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>FOLLOWERS</Text>
        <View style={{ width: 28 }} /> 
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#39FF14" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={followers}
          keyExtractor={(item, index) => item.firebaseUid || item._id || index.toString()}
          renderItem={renderFollowerItem}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No followers yet. Start sharing!</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingHorizontal: 20 },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    marginTop: 50, 
    marginBottom: 30 
  },
  headerTitle: { color: '#39FF14', fontSize: 20, fontWeight: 'bold', letterSpacing: 1 },
  followerCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#0a0a0a', 
    padding: 15, 
    borderRadius: 15, 
    marginBottom: 15, 
    borderWidth: 1, 
    borderColor: '#111',
    justifyContent: 'space-between'
  },
  profileTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  avatar: { width: 50, height: 50, borderRadius: 25, borderWidth: 1, borderColor: '#39FF14' },
  info: { flex: 1, marginLeft: 15 },
  username: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  status: { color: '#666', fontSize: 12, marginTop: 2 },
  followBtn: { 
    backgroundColor: '#39FF14', 
    paddingVertical: 6, 
    paddingHorizontal: 12, 
    borderRadius: 20 
  },
  followBtnText: { color: 'black', fontSize: 11, fontWeight: 'bold' },
  followingBtn: {
    backgroundColor: '#151515',
    borderWidth: 1,
    borderColor: '#333'
  },
  followingBtnText: {
    color: '#888'
  },
  emptyText: { color: '#444', textAlign: 'center', marginTop: 50 }
});
