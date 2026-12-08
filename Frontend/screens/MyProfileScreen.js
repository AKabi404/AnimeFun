import React, { useState, useEffect } from "react";
import { 
  View, Text, StyleSheet, Image, TouchableOpacity, 
  ScrollView, Alert, ActivityIndicator, Modal, TextInput, Platform, Switch
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "../firebase";
import { signOut } from "firebase/auth";
import { fetchUserProfile, updateUserProfileData } from "../services/api";
import BottomNavBar from "../components/BottomNavBar";

const BADGE_CONFIG = {
  "Streak Novice": { icon: "fire", color: "#FF9800" },
  "Flame Striker": { icon: "lightning-bolt", color: "#39FF14" },
  "Royale Legend": { icon: "crown", color: "#FFD700" },
  "Party Host": { icon: "account-group", color: "#7F5AF0" },
  "Otaku": { icon: "medal", color: "#39FF14" },
  "Top Reviewer": { icon: "star-circle", color: "#FFD700" },
  "Manga Sage": { icon: "book-open-variant", color: "#3498db" },
};

const AVATAR_PRESETS = [
  "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=300&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=300&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1563089145-599997674d42?w=300&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=300&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=300&auto=format&fit=crop&q=80",
];

export default function MyProfileScreen({ navigation }) {
  const currentUser = auth.currentUser;
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Settings & Edit Profile Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  
  // Edit Profile form state
  const [editUsername, setEditUsername] = useState("");
  const [editBio, setEditBio] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Settings state
  const [streamQuality, setStreamQuality] = useState("1080p FHD");
  const [defaultAudio, setDefaultAudio] = useState("Japanese (Sub)");
  const [notifyWatchInvites, setNotifyWatchInvites] = useState(true);
  const [hardwareAcceleration, setHardwareAcceleration] = useState(true);

  useEffect(() => {
    loadUserData();
  }, [currentUser]);

  const loadUserData = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      const data = await fetchUserProfile(currentUser.uid);
      if (data) {
        setProfile(data);
        setEditUsername(data.username || currentUser.displayName || "");
        setEditBio(data.bio || "Anime enthusiast ⚔️");
        setSelectedAvatar(data.avatar || currentUser.photoURL || AVATAR_PRESETS[0]);
      }
    } catch (err) {
      console.error("[MyProfileScreen] Error loading profile:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!currentUser?.uid) return;
    if (!editUsername.trim()) {
      Alert.alert("Username Required", "Please enter a valid username.");
      return;
    }

    try {
      setSavingProfile(true);
      const res = await updateUserProfileData(currentUser.uid, {
        username: editUsername.trim(),
        avatar: selectedAvatar,
        bio: editBio.trim(),
      });

      if (res) {
        setProfile((prev) => ({
          ...prev,
          username: editUsername.trim(),
          avatar: selectedAvatar,
          bio: editBio.trim(),
        }));
        setIsEditProfileOpen(false);
        Alert.alert("Profile Updated", "Your avatar and profile details have been saved!");
      }
    } catch (err) {
      Alert.alert("Update Error", "Failed to update profile details.");
    } finally {
      setSavingProfile(false);
    }
  };

  const pickCustomAvatar = () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = () => setSelectedAvatar(reader.result);
          reader.readAsDataURL(file);
        }
      };
      input.click();
    } else {
      Alert.alert("Custom Avatar", "Please select from one of the official Anime presets below.");
    }
  };

  const handleSignOut = () => {
    Alert.alert(
      "Sign Out",
      "Are you sure you want to sign out of AnimeRoyale?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Sign Out", 
          style: "destructive", 
          onPress: async () => {
            try {
              await signOut(auth);
            } catch (e) {
              console.error("Sign out error:", e);
            }
          } 
        }
      ]
    );
  };

  // Calculate XP & Rank
  const totalXp = profile?.xp || 75;
  const levelXp = totalXp % 200;
  const xpPercent = Math.min(100, Math.max(5, Math.floor((levelXp / 200) * 100)));
  const levelNum = Math.floor(totalXp / 200) + 1;

  const getRankName = (lvl) => {
    if (lvl >= 10) return "Rank: Royale Legend";
    if (lvl >= 6) return "Rank: S-Class";
    if (lvl >= 4) return "Rank: A-Class";
    if (lvl >= 2) return "Rank: B-Class";
    return "Rank: C-Class";
  };

  // User badges
  const userBadges = (profile?.badges && profile.badges.length > 0)
    ? profile.badges.map((bName, idx) => ({
        id: `badge-${idx}`,
        name: bName,
        icon: BADGE_CONFIG[bName]?.icon || "medal",
        color: BADGE_CONFIG[bName]?.color || "#39FF14",
      }))
    : [
        { id: 'b1', name: 'Otaku', icon: 'medal', color: '#39FF14' },
        { id: 'b2', name: 'Top Reviewer', icon: 'star-circle', color: '#FFD700' },
        { id: 'b3', name: 'Manga Sage', icon: 'book-open-variant', color: '#3498db' },
      ];

  // Watch history / watchlist
  const watchListItems = (profile?.watchlist && profile.watchlist.length > 0)
    ? profile.watchlist.slice(0, 4)
    : [
        { id: '1', title: 'Solo Leveling: Arise', progress: 'Ep 1 - Ready to stream', date: 'Dual Audio', image: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600&auto=format&fit=crop&q=80' },
        { id: '2', title: 'Demon Slayer: Hashira Training', progress: 'Ep 1 - Ready to stream', date: 'Dual Audio', image: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=600&auto=format&fit=crop&q=80' },
      ];

  const followerCount = profile?.followers ? (Array.isArray(profile.followers) ? profile.followers.length : profile.followers) : 0;
  const followingCount = profile?.following ? (Array.isArray(profile.following) ? profile.following.length : profile.following) : 0;

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="chevron-left" size={32} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>MY DASHBOARD</Text>
        <TouchableOpacity onPress={() => setIsSettingsOpen(true)} style={styles.headerBtn}>
          <MaterialCommunityIcons name="cog-outline" size={26} color="#39FF14" />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* OWNER PROFILE CARD */}
        <View style={styles.profileCard}>
          <TouchableOpacity 
            style={styles.avatarWrapper} 
            onPress={() => setIsEditProfileOpen(true)}
            activeOpacity={0.8}
          >
            <Image 
              source={{ uri: profile?.avatar || currentUser?.photoURL || AVATAR_PRESETS[0] }} 
              style={styles.avatar} 
            />
            <View style={styles.avatarEditBadge}>
              <MaterialCommunityIcons name="camera-outline" size={14} color="#000" />
            </View>
            <View style={styles.levelBadge}>
              <Text style={styles.levelText}>{profile?.level || `LVL ${levelNum}`}</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.userRow}>
            <Text style={styles.username}>
              {profile?.username || currentUser?.displayName || currentUser?.email?.split("@")[0] || "AnimeWarrior"}{" "}
            </Text>
            <MaterialCommunityIcons name="check-decagram" size={18} color="#39FF14" />
          </View>
          <Text style={styles.userBio}>{profile?.bio || "Anime enthusiast ⚔️"}</Text>
          <Text style={styles.userEmail}>{currentUser?.email || "otaku@animeroyale.com"}</Text>

          {/* EDIT PROFILE BUTTON */}
          <TouchableOpacity 
            style={styles.editProfileBtn} 
            onPress={() => setIsEditProfileOpen(true)}
          >
            <MaterialCommunityIcons name="account-edit" size={16} color="#39FF14" />
            <Text style={styles.editProfileText}>EDIT PROFILE & AVATAR</Text>
          </TouchableOpacity>

          {/* STREAK CALLOUT */}
          {profile?.streakCount ? (
            <View style={styles.streakBadge}>
              <MaterialCommunityIcons name="fire" size={16} color="#FF9800" />
              <Text style={styles.streakText}>{profile.streakCount} Day Streak Active</Text>
            </View>
          ) : null}
          
          {/* XP PROGRESS BAR */}
          <View style={styles.xpContainer}>
            <View style={styles.xpHeader}>
              <Text style={styles.xpLabel}>{getRankName(levelNum)}</Text>
              <Text style={styles.xpValue}>{levelXp}/200 XP (Total: {totalXp} XP)</Text>
            </View>
            <View style={styles.xpBarBackground}>
              <View style={[styles.xpBarFill, { width: `${xpPercent}%` }]} />
            </View>
          </View>
        </View>

        {/* STATS BUTTONS */}
        <View style={styles.statsRow}>
          <TouchableOpacity 
            style={styles.statItem} 
            onPress={() => navigation.navigate("FollowersListScreen", { userId: currentUser?.uid })}
          >
            <Text style={styles.statNum}>{followerCount}</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />
          <TouchableOpacity 
            style={styles.statItem} 
            onPress={() => navigation.navigate("FollowingListScreen", { userId: currentUser?.uid })}
          >
            <Text style={styles.statNum}>{followingCount}</Text>
            <Text style={styles.statLabel}>Following</Text>
          </TouchableOpacity>
        </View>

        {/* ACHIEVEMENT BADGES */}
        <Text style={styles.sectionTitle}>ACHIEVEMENTS & BADGES</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.badgeScroll}>
          {userBadges.map((badge) => (
            <View key={badge.id} style={styles.badgeCard}>
              <MaterialCommunityIcons name={badge.icon} size={28} color={badge.color} />
              <Text style={styles.badgeName} numberOfLines={1}>{badge.name}</Text>
            </View>
          ))}
        </ScrollView>

        {/* WATCH HISTORY / WATCHLIST */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>CONTINUE WATCHING</Text>
          <TouchableOpacity onPress={() => navigation.navigate("WatchlistScreen")}>
            <Text style={styles.viewAllText}>VIEW ALL</Text>
          </TouchableOpacity>
        </View>
        
        {watchListItems.map((item, idx) => (
          <TouchableOpacity 
            key={item.id || item.animeId || idx} 
            style={styles.historyCard}
            onPress={() => navigation.navigate("VideoPlayer", {
              animeTitle: item.title,
              videoSource: item.videoUrl || "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
            })}
          >
            {item.image ? (
              <Image source={{ uri: item.image }} style={styles.historyImg} />
            ) : (
              <View style={styles.historyImgStub} />
            )}
            <View style={styles.historyInfo}>
              <Text style={styles.historyTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.historyProgress}>{item.progress || item.rating ? `⭐ ${item.rating}` : "Episode 1"}</Text>
              <Text style={styles.historyDate}>{item.date || "Dual Audio (JPN / ENG)"}</Text>
            </View>
            <View style={styles.playIcon}>
              <MaterialCommunityIcons name="play-circle" size={32} color="#39FF14" />
            </View>
          </TouchableOpacity>
        ))}

        {/* LOGOUT BUTTON */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleSignOut}>
          <MaterialCommunityIcons name="logout" size={20} color="#ff4d4d" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

      </ScrollView>

      {/* EDIT PROFILE & AVATAR MODAL */}
      <Modal visible={isEditProfileOpen} transparent animationType="slide" onRequestClose={() => setIsEditProfileOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.editProfileCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>EDIT PROFILE & AVATAR</Text>
              <TouchableOpacity onPress={() => setIsEditProfileOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#888" />
              </TouchableOpacity>
            </View>

            {/* Current Avatar Preview */}
            <View style={{ alignItems: "center", marginVertical: 12 }}>
              <Image source={{ uri: selectedAvatar }} style={styles.previewAvatar} />
              <TouchableOpacity onPress={pickCustomAvatar} style={styles.customUploadBtn}>
                <MaterialCommunityIcons name="camera" size={14} color="#39FF14" />
                <Text style={styles.customUploadText}>UPLOAD PHOTO / CAMERA</Text>
              </TouchableOpacity>
            </View>

            {/* Avatar Presets Selection */}
            <Text style={styles.inputLabel}>CHOOSE ANIME AVATAR</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {AVATAR_PRESETS.map((presetUrl, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => setSelectedAvatar(presetUrl)}
                  style={[
                    styles.presetAvatarBox,
                    selectedAvatar === presetUrl && styles.presetAvatarSelected,
                  ]}
                >
                  <Image source={{ uri: presetUrl }} style={styles.presetAvatarImg} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>DISPLAY USERNAME</Text>
            <TextInput
              style={styles.modalInput}
              value={editUsername}
              onChangeText={setEditUsername}
              placeholder="Username"
              placeholderTextColor="#555"
            />

            <Text style={styles.inputLabel}>BIO / STATUS</Text>
            <TextInput
              style={[styles.modalInput, { height: 60 }]}
              value={editBio}
              onChangeText={setEditBio}
              placeholder="e.g. Watching Jujutsu Kaisen 🍿"
              placeholderTextColor="#555"
              multiline
            />

            <TouchableOpacity 
              style={styles.saveBtn} 
              onPress={handleSaveProfile}
              disabled={savingProfile}
            >
              {savingProfile ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text style={styles.saveBtnText}>SAVE PROFILE</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* SETTINGS MODAL */}
      <Modal visible={isSettingsOpen} transparent animationType="slide" onRequestClose={() => setIsSettingsOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.settingsCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <MaterialCommunityIcons name="cog" size={22} color="#39FF14" style={{ marginRight: 8 }} />
                <Text style={styles.modalTitle}>APP PREFERENCES</Text>
              </View>
              <TouchableOpacity onPress={() => setIsSettingsOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#888" />
              </TouchableOpacity>
            </View>

            {/* Quality Preference */}
            <Text style={styles.settingSectionHeader}>STREAMING PLAYBACK</Text>
            <View style={styles.settingItemRow}>
              <Text style={styles.settingLabel}>Default Quality</Text>
              <View style={styles.qualitySelectorRow}>
                {["1080p FHD", "720p HD", "480p SD"].map((q) => (
                  <TouchableOpacity
                    key={q}
                    style={[styles.qualityPill, streamQuality === q && styles.qualityPillActive]}
                    onPress={() => setStreamQuality(q)}
                  >
                    <Text style={[styles.qualityPillText, streamQuality === q && styles.qualityPillTextActive]}>
                      {q}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Audio Track Preference */}
            <View style={styles.settingItemRow}>
              <Text style={styles.settingLabel}>Preferred Audio</Text>
              <View style={styles.qualitySelectorRow}>
                {["Japanese (Sub)", "English (Dub)"].map((a) => (
                  <TouchableOpacity
                    key={a}
                    style={[styles.qualityPill, defaultAudio === a && styles.qualityPillActive]}
                    onPress={() => setDefaultAudio(a)}
                  >
                    <Text style={[styles.qualityPillText, defaultAudio === a && styles.qualityPillTextActive]}>
                      {a}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Toggles */}
            <Text style={[styles.settingSectionHeader, { marginTop: 14 }]}>NOTIFICATIONS & PERFORMANCE</Text>
            <View style={styles.settingToggleRow}>
              <Text style={styles.settingLabel}>Watch Party Invite Notifications</Text>
              <Switch
                value={notifyWatchInvites}
                onValueChange={setNotifyWatchInvites}
                trackColor={{ false: "#222", true: "#39FF14" }}
                thumbColor={notifyWatchInvites ? "#000" : "#666"}
              />
            </View>

            <View style={styles.settingToggleRow}>
              <Text style={styles.settingLabel}>Hardware Video Acceleration</Text>
              <Switch
                value={hardwareAcceleration}
                onValueChange={setHardwareAcceleration}
                trackColor={{ false: "#222", true: "#39FF14" }}
                thumbColor={hardwareAcceleration ? "#000" : "#666"}
              />
            </View>

            {/* Storage / Cache */}
            <TouchableOpacity
              style={styles.clearCacheBtn}
              onPress={() => Alert.alert("Storage Cleared", "Temporary stream cache and video buffers have been cleaned.")}
            >
              <MaterialCommunityIcons name="broom" size={18} color="#aaa" />
              <Text style={styles.clearCacheText}>Clear Stream Cache (42 MB)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.saveBtn} onPress={() => setIsSettingsOpen(false)}>
              <Text style={styles.saveBtnText}>APPLY SETTINGS</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* BOTTOM NAVIGATION BAR */}
      <BottomNavBar activeTab="Profile" navigation={navigation} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 50, marginBottom: 20 },
  headerTitle: { color: 'white', fontSize: 18, fontWeight: 'bold', letterSpacing: 1 },
  headerBtn: { padding: 4 },
  
  profileCard: { alignItems: 'center', backgroundColor: '#0a0a0a', padding: 25, borderRadius: 25, borderWidth: 1, borderColor: '#151515' },
  avatarWrapper: { position: 'relative', marginBottom: 12 },
  avatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: '#39FF14' },
  avatarEditBadge: {
    position: "absolute",
    top: 2,
    right: 2,
    backgroundColor: "#39FF14",
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#000",
  },
  levelBadge: { position: 'absolute', bottom: -5, alignSelf: "center", backgroundColor: '#39FF14', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  levelText: { color: 'black', fontSize: 10, fontWeight: 'bold' },
  userRow: { flexDirection: "row", alignItems: "center" },
  username: { color: 'white', fontSize: 22, fontWeight: 'bold' },
  userBio: { color: '#aaa', fontSize: 12, marginTop: 4, fontStyle: "italic" },
  userEmail: { color: '#666', fontSize: 12, marginTop: 4 },

  editProfileBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    marginTop: 12,
  },
  editProfileText: {
    color: "#39FF14",
    fontSize: 11,
    fontWeight: "bold",
    marginLeft: 6,
    letterSpacing: 0.5,
  },

  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1205',
    borderWidth: 1,
    borderColor: '#FF9800',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 12,
  },
  streakText: {
    color: '#FF9800',
    fontSize: 11,
    fontWeight: 'bold',
    marginLeft: 4,
  },

  xpContainer: { width: '100%', marginTop: 20 },
  xpHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  xpLabel: { color: '#39FF14', fontSize: 11, fontWeight: 'bold' },
  xpValue: { color: '#666', fontSize: 11 },
  xpBarBackground: { height: 6, backgroundColor: '#1a1a1a', borderRadius: 3 },
  xpBarFill: { height: '100%', backgroundColor: '#39FF14', borderRadius: 3 },

  statsRow: { flexDirection: 'row', backgroundColor: '#0a0a0a', marginVertical: 20, borderRadius: 20, padding: 15, borderWidth: 1, borderColor: '#111' },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  statLabel: { color: '#666', fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: '100%', backgroundColor: '#1a1a1a' },

  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 25,
    marginBottom: 15,
  },
  sectionTitle: { color: '#39FF14', fontSize: 12, fontWeight: 'bold', letterSpacing: 2 },
  viewAllText: { color: "#888", fontSize: 11, fontWeight: "bold" },
  badgeScroll: { flexDirection: 'row' },
  badgeCard: { backgroundColor: '#0a0a0a', width: 90, height: 90, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 15, borderWidth: 1, borderColor: '#111', paddingHorizontal: 6 },
  badgeName: { color: 'white', fontSize: 10, marginTop: 8, fontWeight: '500', textAlign: 'center' },

  historyCard: { flexDirection: 'row', backgroundColor: '#0a0a0a', padding: 12, borderRadius: 15, marginBottom: 12, alignItems: 'center', borderWidth: 1, borderColor: '#111' },
  historyImg: { width: 60, height: 60, borderRadius: 10, backgroundColor: '#111' },
  historyImgStub: { width: 60, height: 60, backgroundColor: '#111', borderRadius: 10 },
  historyInfo: { flex: 1, marginLeft: 15 },
  historyTitle: { color: 'white', fontSize: 14, fontWeight: 'bold' },
  historyProgress: { color: '#39FF14', fontSize: 11, marginTop: 3 },
  historyDate: { color: '#555', fontSize: 10, marginTop: 2 },
  playIcon: { marginLeft: 10 },

  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 40, padding: 15, borderRadius: 15, backgroundColor: 'rgba(255, 77, 77, 0.05)', borderWidth: 1, borderColor: 'rgba(255, 77, 77, 0.2)' },
  logoutText: { color: '#ff4d4d', marginLeft: 10, fontWeight: 'bold' },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  editProfileCard: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#0d0d0d",
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
  },
  settingsCard: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#0d0d0d",
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: "#222",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    color: "#39FF14",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  previewAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: "#39FF14",
  },
  customUploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },
  customUploadText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
    marginLeft: 4,
  },
  inputLabel: {
    color: "#888",
    fontSize: 10,
    fontWeight: "bold",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  presetAvatarBox: {
    marginRight: 10,
    borderRadius: 25,
    padding: 2,
    borderWidth: 2,
    borderColor: "transparent",
  },
  presetAvatarSelected: {
    borderColor: "#39FF14",
  },
  presetAvatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  modalInput: {
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "#252525",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: "#fff",
    fontSize: 13,
    marginBottom: 14,
  },
  saveBtn: {
    backgroundColor: "#39FF14",
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: "center",
    marginTop: 10,
  },
  saveBtnText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 13,
    letterSpacing: 1,
  },

  // Settings Items
  settingSectionHeader: {
    color: "#666",
    fontSize: 10,
    fontWeight: "bold",
    letterSpacing: 1,
    marginBottom: 10,
  },
  settingItemRow: {
    marginBottom: 14,
  },
  settingLabel: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
  },
  qualitySelectorRow: {
    flexDirection: "row",
  },
  qualityPill: {
    backgroundColor: "#161616",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#282828",
    marginRight: 8,
  },
  qualityPillActive: {
    backgroundColor: "#39FF14",
    borderColor: "#39FF14",
  },
  qualityPillText: {
    color: "#888",
    fontSize: 11,
    fontWeight: "bold",
  },
  qualityPillTextActive: {
    color: "#000",
  },
  settingToggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#151515",
  },
  clearCacheBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#141414",
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#252525",
  },
  clearCacheText: {
    color: "#aaa",
    fontSize: 11,
    marginLeft: 6,
  },
});
