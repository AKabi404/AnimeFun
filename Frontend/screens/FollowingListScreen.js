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
import { fetchUserFollowing, followUser } from "../services/api";

export default function FollowingListScreen({ route, navigation }) {
  const currentUserId = auth.currentUser?.uid;
  const targetUserId = route.params?.userId || currentUserId;

  const [following, setFollowing] = useState([]);
  const [unfollowedIds, setUnfollowedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFollowing();
  }, [targetUserId]);

  const loadFollowing = async () => {
    if (!targetUserId) return;
    try {
      setLoading(true);
      const data = await fetchUserFollowing(targetUserId);
      setFollowing(data || []);
    } catch (err) {
      console.error("[FollowingListScreen] Error loading following list:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleFollow = async (item) => {
    const targetId = item.firebaseUid || item._id;
    if (!currentUserId || !targetId) return;

    try {
      const res = await followUser(currentUserId, targetId);
      if (res) {
        setUnfollowedIds((prev) => {
          const updated = new Set(prev);
          if (res.isFollowing) {
            updated.delete(targetId);
            if (item._id) updated.delete(item._id);
          } else {
            updated.add(targetId);
            if (item._id) updated.add(item._id);
          }
          return updated;
        });
      }
    } catch (err) {
      console.error("[FollowingListScreen] Error toggling follow:", err);
    }
  };

  const renderItem = ({ item }) => {
    const targetId = item.firebaseUid || item._id;
    const isUnfollowed = unfollowedIds.has(targetId) || (item._id && unfollowedIds.has(item._id));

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
              {isUnfollowed ? "Not following" : (item.level ? `${item.level} • Following` : "Following")}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.unfollowBtn, isUnfollowed && styles.followBackBtn]}
          onPress={() => handleToggleFollow(item)}
        >
          <Text style={[styles.unfollowBtnText, isUnfollowed && styles.followBackBtnText]}>
            {isUnfollowed ? "Follow Back" : "Unfollow"}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>FOLLOWING</Text>
        <View style={{ width: 28 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#39FF14" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={following}
          keyExtractor={(item, index) => item.firebaseUid || item._id || index.toString()}
          renderItem={renderItem}
          ListEmptyComponent={
            <Text style={styles.emptyText}>You are not following anyone yet.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 50, marginBottom: 30 },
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
  unfollowBtn: { 
    backgroundColor: '#111', 
    borderWidth: 1, 
    borderColor: '#ff4d4d', 
    paddingVertical: 6, 
    paddingHorizontal: 12, 
    borderRadius: 20 
  },
  unfollowBtnText: { color: '#ff4d4d', fontSize: 11, fontWeight: 'bold' },
  followBackBtn: {
    backgroundColor: '#39FF14',
    borderColor: '#39FF14'
  },
  followBackBtnText: {
    color: '#000',
    fontSize: 11,
    fontWeight: 'bold'
  },
  emptyText: { color: '#444', textAlign: 'center', marginTop: 50 }
});
