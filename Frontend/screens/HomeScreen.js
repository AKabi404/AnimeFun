import React, { useState, useEffect } from "react";
import { 
  View, Text, StyleSheet, TextInput, TouchableOpacity, 
  ScrollView, Modal, Pressable, useWindowDimensions, Alert, ActivityIndicator 
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { db, auth } from "../firebase";
import { doc, updateDoc, arrayUnion } from "firebase/firestore";
import AnimeCard from "../components/AnimeCard";
import CreateRoomModal from "../components/CreateRoomModal";
import BottomNavBar from "../components/BottomNavBar";
import { 
  fetchAnimeCatalog, 
  fetchActiveRooms, 
  joinWatchRoom, 
  checkInStreak 
} from "../services/api";

// Fallback anime data with high-res cover art if server is initializing
const FALLBACK_SECTIONS = [
  {
    id: "1",
    title: "Recently Updated",
    data: [
      {
        id: "a1",
        title: "Demon Slayer: Swordsmith Village",
        alternativeTitles: ["Kimetsu no Yaiba: Katanakaji no Sato-hen", "Demon Slayer Season 3"],
        genres: ["Action", "Fantasy", "Historical"],
        sub: "Ep 11",
        rating: 4.9,
        coverImage: "https://cdn.myanimelist.net/images/anime/1765/135099l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        episodes: [
          { episodeNumber: 1, title: "Someone's Dream", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4", videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4", videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4" },
          { episodeNumber: 2, title: "Yoriichi Type Zero", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4", videoUrlEn: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4", videoUrlJp: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" },
        ]
      },
      {
        id: "a2",
        title: "Jujutsu Kaisen Season 2",
        alternativeTitles: ["Jujutsu Kaisen 2nd Season", "JJK Season 2"],
        genres: ["Supernatural", "Action", "Dark Fantasy"],
        sub: "Ep 23",
        rating: 5.0,
        coverImage: "https://cdn.myanimelist.net/images/anime/1792/138022l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        episodes: [
          { episodeNumber: 1, title: "Hidden Inventory", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4" }
        ]
      },
      {
        id: "a3",
        title: "One Piece",
        alternativeTitles: ["One Piece", "OP", "Egghead Island Arc"],
        genres: ["Adventure", "Action", "Fantasy"],
        sub: "Ep 1100",
        rating: 4.9,
        coverImage: "https://cdn.myanimelist.net/images/anime/1244/138851l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        episodes: [
          { episodeNumber: 1100, title: "Powers on a Different Level!", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4" }
        ]
      },
      {
        id: "a4",
        title: "Solo Leveling",
        alternativeTitles: ["Ore dake Level Up na Ken", "Na Honjaman Level Up"],
        genres: ["Action", "Fantasy"],
        sub: "Ep 12",
        rating: 4.8,
        coverImage: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        episodes: [
          { episodeNumber: 1, title: "I'm Used to It", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4" }
        ]
      },
    ]
  },
  {
    id: "2",
    title: "Popular This Week",
    data: [
      {
        id: "b1",
        title: "Spy x Family",
        alternativeTitles: ["SPY×FAMILY", "Spy Family"],
        genres: ["Comedy", "Action", "Slice of Life"],
        sub: "Comedy",
        rating: 4.7,
        coverImage: "https://cdn.myanimelist.net/images/anime/1441/122795l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4",
        episodes: [
          { episodeNumber: 1, title: "Operation Strix", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4" }
        ]
      },
      {
        id: "b2",
        title: "Chainsaw Man",
        alternativeTitles: ["Chainsaw Man", "CSM"],
        genres: ["Action", "Dark Fantasy", "Horror"],
        sub: "Action",
        rating: 4.9,
        coverImage: "https://cdn.myanimelist.net/images/anime/1806/126216l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4",
        episodes: [
          { episodeNumber: 1, title: "Dog & Chainsaw", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4" }
        ]
      },
      {
        id: "b3",
        title: "Blue Lock",
        alternativeTitles: ["Blue Lock", "BLUELOCK"],
        genres: ["Sports", "Thriller"],
        sub: "Sports",
        rating: 4.8,
        coverImage: "https://cdn.myanimelist.net/images/anime/1258/126929l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        episodes: [
          { episodeNumber: 1, title: "Dream", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4" }
        ]
      },
      {
        id: "b4",
        title: "Attack on Titan",
        alternativeTitles: ["Shingeki no Kyojin", "AOT"],
        genres: ["Action", "Mystery", "Military"],
        sub: "Action",
        rating: 5.0,
        coverImage: "https://cdn.myanimelist.net/images/anime/1000/110531l.jpg",
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        episodes: [
          { episodeNumber: 1, title: "To You, in 2000 Years", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" }
        ]
      },
    ]
  }
];

export default function HomeScreen({ navigation, route }) {
  const { width } = useWindowDimensions();
  const isDesktop = width > 1000;
  const cardWidth = isDesktop ? "23.5%" : "48%";

  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchHovered, setIsSearchHovered] = useState(false);
  const [sections, setSections] = useState(FALLBACK_SECTIONS);
  const [activeRooms, setActiveRooms] = useState([]);
  const [rawAnimeList, setRawAnimeList] = useState([]);

  // Watch Party Modals
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [isJoinRoomOpen, setIsJoinRoomOpen] = useState(false);
  const [joinInputId, setJoinInputId] = useState("");
  const [joinInputPasscode, setJoinInputPasscode] = useState("");
  const [joiningLoading, setJoiningLoading] = useState(false);

  // Daily Streak State
  const [streakData, setStreakData] = useState({ streakCount: 1, xp: 100, checkedIn: false });
  const [streakLoading, setStreakLoading] = useState(false);

  // 1. Initial Load: Anime catalog, active watch rooms & streak
  useEffect(() => {
    loadCatalog();
    loadRooms();
    handleStreakCheckIn(false);
  }, []);

  const partitionCatalog = (list) => {
    const mid = Math.ceil(list.length / 2);
    setSections([
      { id: "1", title: "Recently Updated", data: list.slice(0, mid) },
      { id: "2", title: "Popular This Week", data: list.slice(mid) },
    ]);
  };

  const loadCatalog = async () => {
    const list = await fetchAnimeCatalog("");
    if (list && list.length > 0) {
      setRawAnimeList(list);
      partitionCatalog(list);
    }
  };

  const loadRooms = async () => {
    const rooms = await fetchActiveRooms();
    setActiveRooms(rooms || []);
  };

  // Search filter: always searches across root rawAnimeList (title, alternative titles, genres)
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length > 0) {
      const sourceList = rawAnimeList.length > 0
        ? rawAnimeList
        : FALLBACK_SECTIONS.flatMap(s => s.data);

      const filtered = sourceList.filter(item => {
        const titleMatch = (item.title || "").toLowerCase().includes(q);
        const altMatch = (item.alternativeTitles || []).some(t => t.toLowerCase().includes(q));
        const genreMatch = (item.genres || []).some(g => g.toLowerCase().includes(q)) || (item.sub || "").toLowerCase().includes(q);
        return titleMatch || altMatch || genreMatch;
      });

      setSections([
        { id: "search_results", title: `Search Results (${filtered.length})`, data: filtered }
      ]);
    } else {
      if (rawAnimeList.length > 0) {
        partitionCatalog(rawAnimeList);
      } else {
        setSections(FALLBACK_SECTIONS);
      }
    }
  }, [searchQuery, rawAnimeList]);

  // Streak Check-in Action
  const handleStreakCheckIn = async (manualClick = false) => {
    if (!auth.currentUser) return;
    try {
      setStreakLoading(true);
      const res = await checkInStreak(auth.currentUser.uid);
      if (res) {
        setStreakData({
          streakCount: res.streakCount,
          xp: res.xp,
          checkedIn: res.alreadyCheckedInToday,
        });
        if (manualClick) {
          Alert.alert("Streak Claimed! 🔥", res.message);
        }
      }
    } catch (e) {
      // streak catch
    } finally {
      setStreakLoading(false);
    }
  };

  // Join Room by ID
  const handleJoinById = async () => {
    if (!joinInputId.trim()) {
      Alert.alert("Missing Room ID", "Please enter the Watch Party Room ID");
      return;
    }
    try {
      setJoiningLoading(true);
      const joinedRoom = await joinWatchRoom(
        joinInputId.trim(),
        joinInputPasscode.trim() || null,
        auth.currentUser?.uid
      );
      setJoiningLoading(false);
      setIsJoinRoomOpen(false);
      navigation.navigate("WatchParty", { room: joinedRoom });
    } catch (err) {
      setJoiningLoading(false);
      Alert.alert("Join Failed", err.message || "Invalid Room ID or Passcode");
    }
  };

  // Watch Party Room Created Callback
  const handleRoomCreated = (newRoom) => {
    loadRooms();
    navigation.navigate("WatchParty", { room: newRoom });
  };

  const addToWatchlist = async (anime) => {
    try {
      if (!auth.currentUser) {
        Alert.alert("Error", "Login required to add to watchlist.");
        return;
      }
      const userRef = doc(db, "users", auth.currentUser.uid);
      await updateDoc(userRef, {
        watchlist: arrayUnion({ 
          id: anime.id || anime._id,
          title: anime.title, 
          image: anime.coverImage || anime.image,
          sub: anime.sub || "Anime",
          rating: anime.rating || 5,
          addedAt: new Date().toISOString() 
        })
      });
      Alert.alert("Success", "Added to Watchlist! ✅");
    } catch (e) {
      Alert.alert("Error", "Could not add to watchlist.");
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. LEFT SIDEBAR MODAL */}
      <Modal visible={isSidebarOpen} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <Pressable style={styles.modalOverlay} onPress={() => setSidebarOpen(false)} />
          <View style={styles.leftSidebar}>
            <Text style={styles.sidebarTitle}>Anime <Text style={{color: '#39FF14'}}>Fun</Text></Text>
            <SidebarItem icon="account-group" label="Friends" onPress={() => {setSidebarOpen(false); navigation.navigate("FriendsScreen");}} />
            <SidebarItem icon="earth" label="Global Chat" onPress={() => {setSidebarOpen(false); navigation.navigate("GlobalChat");}} />
            <SidebarItem icon="television-play" label="Watch Party" onPress={() => {setSidebarOpen(false); setIsCreateRoomOpen(true);}} />
            <SidebarItem icon="account-circle" label="Profile" onPress={() => {setSidebarOpen(false); navigation.navigate("MyProfileScreen");}} />
          </View>
        </View>
      </Modal>

      {/* 2. TOP NAVBAR */}
      <View style={styles.navbar}>
        <Text style={styles.brand}>Anime <Text style={styles.neonText}>Fun</Text></Text>
        <View style={[styles.searchBox, isSearchHovered && styles.searchBoxHover]}>
          <MaterialCommunityIcons name="magnify" size={20} color={isSearchHovered ? "#39FF14" : "#555"} />
          <TextInput 
            placeholder="Search animes..." 
            placeholderTextColor={isSearchHovered ? "#39FF14" : "#555"} 
            style={[styles.searchInput, { color: isSearchHovered ? "#39FF14" : "white" }]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchHovered(true)}
            onBlur={() => setIsSearchHovered(false)}
          />
        </View>
        <TouchableOpacity onPress={() => setIsCreateRoomOpen(true)}>
          <MaterialCommunityIcons name="television-play" size={26} color="#39FF14" />
        </TouchableOpacity>
      </View>

      {/* 3. MAIN CONTENT */}
      <ScrollView contentContainerStyle={styles.mainScroll}>
        {/* HERO SECTION */}
        <View style={styles.hero}>
          <Text style={styles.heroSub}>FEATURED NOW</Text>
          <Text style={styles.heroTitle}>ATTACK ON TITAN</Text>
          <View style={styles.heroBtnRow}>
            <TouchableOpacity 
              style={styles.neonBtn}
              onPress={() => {
                const aot = rawAnimeList.find(a => a.title.toLowerCase().includes("attack")) || FALLBACK_SECTIONS[1].data[3];
                navigation.navigate("AnimeDetail", { anime: aot });
              }}
            >
              <Text style={styles.btnText}>WATCH NOW</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.watchPartyHeroBtn}
              onPress={() => setIsCreateRoomOpen(true)}
            >
              <MaterialCommunityIcons name="account-group" size={18} color="#39FF14" />
              <Text style={styles.watchPartyHeroText}>HOST PARTY</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* DAILY STREAKS & REWARDS WIDGET ("Rewards and Strikes") */}
        <View style={styles.streakCard}>
          <View style={styles.streakLeft}>
            <Text style={styles.streakFlame}>🔥</Text>
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.streakTitle}>{streakData.streakCount} DAY STREAK!</Text>
              <Text style={styles.streakSub}>Keep watching daily to earn XP & Otaku Badges</Text>
            </View>
          </View>
          <TouchableOpacity 
            style={[styles.streakClaimBtn, streakData.checkedIn && styles.streakClaimedBtn]}
            onPress={() => handleStreakCheckIn(true)}
            disabled={streakLoading || streakData.checkedIn}
          >
            {streakLoading ? (
              <ActivityIndicator color="#000" size="small" />
            ) : (
              <Text style={[styles.streakClaimText, streakData.checkedIn && styles.streakClaimedText]}>
                {streakData.checkedIn ? "CLAIMED" : "CLAIM +50 XP"}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* PRIVATE WATCH PARTY BAR (HOST / JOIN) */}
        <View style={styles.watchPartyBar}>
          <View style={styles.watchPartyInfo}>
            <MaterialCommunityIcons name="shield-lock" size={26} color="#39FF14" />
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={styles.wpBarTitle}>PRIVATE WATCH PARTY</Text>
              <Text style={styles.wpBarSub}>Host or join a private room with 2-user camera & synced playback</Text>
            </View>
          </View>
          <View style={styles.wpButtonRow}>
            <TouchableOpacity style={styles.wpActionBtn} onPress={() => setIsCreateRoomOpen(true)}>
              <MaterialCommunityIcons name="plus" size={16} color="#000" />
              <Text style={styles.wpActionText}>HOST ROOM</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.wpJoinBtn} onPress={() => setIsJoinRoomOpen(true)}>
              <MaterialCommunityIcons name="login" size={16} color="#39FF14" />
              <Text style={styles.wpJoinText}>JOIN ID</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ANIME CATALOG SECTIONS */}
        {sections.map((section) => (
          <View key={section.id} style={styles.sectionWrap}>
            <Text style={styles.sectionLabel}>{section.title.toUpperCase()}</Text>
            <View style={styles.grid}>
              {section.data.map((item) => (
                <AnimeCard
                  key={item._id || item.id}
                  item={item}
                  width={cardWidth}
                  onPress={() => navigation.navigate("AnimeDetail", { anime: item })}
                  onBookmark={() => addToWatchlist(item)}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      {/* CREATE ROOM MODAL */}
      <CreateRoomModal
        visible={isCreateRoomOpen}
        onClose={() => setIsCreateRoomOpen(false)}
        currentUser={auth.currentUser}
        onRoomCreated={handleRoomCreated}
        animeList={rawAnimeList.length > 0 ? rawAnimeList : FALLBACK_SECTIONS[0].data}
      />

      {/* JOIN ROOM BY ID MODAL */}
      <Modal visible={isJoinRoomOpen} transparent animationType="fade" onRequestClose={() => setIsJoinRoomOpen(false)}>
        <Pressable style={styles.joinModalOverlay} onPress={() => setIsJoinRoomOpen(false)}>
          <Pressable style={styles.joinModalCard} onPress={(e) => e.stopPropagation()}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <MaterialCommunityIcons name="shield-key" size={22} color="#39FF14" style={{ marginRight: 8 }} />
                <Text style={styles.joinModalTitle}>JOIN PRIVATE ROOM</Text>
              </View>
              <TouchableOpacity onPress={() => setIsJoinRoomOpen(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#888" />
              </TouchableOpacity>
            </View>
            <Text style={styles.joinModalSub}>Enter the Room ID and 4-digit PIN shared by the host</Text>

            <TextInput
              style={styles.joinInput}
              placeholder="Room ID (e.g. RM123456)"
              placeholderTextColor="#555"
              value={joinInputId}
              onChangeText={setJoinInputId}
            />

            <TextInput
              style={styles.joinInput}
              placeholder="4-Digit Passcode PIN"
              placeholderTextColor="#555"
              keyboardType="numeric"
              maxLength={6}
              value={joinInputPasscode}
              onChangeText={setJoinInputPasscode}
            />

            <TouchableOpacity style={styles.joinSubmitBtn} onPress={handleJoinById} disabled={joiningLoading}>
              {joiningLoading ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text style={styles.joinSubmitText}>ENTER ROOM</Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 4. BOTTOM NAVIGATION BAR (WITH PROFILE) */}
      <BottomNavBar
        activeTab="Home"
        navigation={navigation}
        onOpenMore={() => setSidebarOpen(true)}
      />
    </View>
  );
}

// Sub-Components
const SidebarItem = ({ icon, label, onPress }) => (
  <TouchableOpacity style={styles.sideLink} onPress={onPress}>
    <MaterialCommunityIcons name={icon} size={22} color="#39FF14" />
    <Text style={styles.sideText}>{label}</Text>
  </TouchableOpacity>
);

const TabItem = ({ icon, label, active, onPress }) => (
  <TouchableOpacity style={styles.navBtn} onPress={onPress}>
    <MaterialCommunityIcons name={icon} size={28} color={active ? "#39FF14" : "#444"} />
    <Text style={[styles.tabLabel, {color: active ? '#39FF14' : '#444'}]}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  modalContainer: { flex: 1, flexDirection: 'row' },
  modalOverlay: { position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.85)' },
  leftSidebar: { width: 280, backgroundColor: "#080808", height: '100%', padding: 30, borderRightWidth: 2, borderRightColor: '#39FF14' },
  sidebarTitle: { color: 'white', fontSize: 26, fontWeight: 'bold', marginBottom: 40 },
  sideLink: { flexDirection: 'row', alignItems: 'center', marginBottom: 25 },
  sideText: { color: '#eee', marginLeft: 15, fontSize: 16 },
  navbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 25 },
  brand: { color: 'white', fontSize: 32, fontWeight: '900' },
  neonText: { color: '#39FF14', textShadowColor: '#39FF14', textShadowRadius: 15 },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0a0a0a', borderRadius: 25, paddingHorizontal: 15, width: '45%', height: 42, borderWidth: 1, borderColor: '#222' },
  searchBoxHover: { borderColor: '#39FF14' },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 14, color: 'white' },
  mainScroll: { paddingHorizontal: '5%', paddingBottom: 120 },
  hero: { backgroundColor: '#0a0a0a', borderRadius: 20, padding: 40, marginBottom: 25, borderWidth: 1, borderColor: '#1a1a1a' },
  heroSub: { color: '#39FF14', fontSize: 12, fontWeight: 'bold', letterSpacing: 2 },
  heroTitle: { color: 'white', fontSize: 38, fontWeight: '900', marginVertical: 10 },
  heroBtnRow: { flexDirection: 'row', alignItems: 'center', marginTop: 15 },
  neonBtn: { backgroundColor: '#39FF14', paddingVertical: 12, paddingHorizontal: 25, borderRadius: 30 },
  btnText: { color: 'black', fontWeight: 'bold' },
  watchPartyHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: '#39FF14',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 30,
    marginLeft: 12,
  },
  watchPartyHeroText: {
    color: '#39FF14',
    fontWeight: 'bold',
    fontSize: 12,
    marginLeft: 6,
  },

  // Streak Card
  streakCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0a0a0a',
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(57, 255, 20, 0.3)',
  },
  streakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  streakFlame: {
    fontSize: 28,
  },
  streakTitle: {
    color: '#39FF14',
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  streakSub: {
    color: '#777',
    fontSize: 11,
    marginTop: 2,
  },
  streakClaimBtn: {
    backgroundColor: '#39FF14',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  streakClaimedBtn: {
    backgroundColor: '#181818',
    borderWidth: 1,
    borderColor: '#333',
  },
  streakClaimText: {
    color: '#000',
    fontSize: 11,
    fontWeight: 'bold',
  },
  streakClaimedText: {
    color: '#666',
  },

  // Watch Party Bar
  watchPartyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#070707',
    padding: 16,
    borderRadius: 16,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: '#181818',
  },
  watchPartyInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  wpBarTitle: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  wpBarSub: {
    color: '#666',
    fontSize: 11,
    marginTop: 2,
  },
  wpButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  wpActionBtn: {
    backgroundColor: '#39FF14',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginRight: 8,
  },
  wpActionText: {
    color: '#000',
    fontSize: 11,
    fontWeight: 'bold',
  },
  wpJoinBtn: {
    backgroundColor: '#151515',
    borderWidth: 1,
    borderColor: '#333',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  wpJoinText: {
    color: '#aaa',
    fontSize: 11,
    fontWeight: 'bold',
  },

  // Active Rooms Carousel
  activeRoomsSection: {
    marginBottom: 25,
  },
  roomCard: {
    backgroundColor: '#0a0a0a',
    padding: 14,
    borderRadius: 14,
    width: 170,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#1a1a1a',
  },
  roomCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#e74c3c',
    marginRight: 5,
  },
  roomLiveText: {
    color: '#e74c3c',
    fontSize: 10,
    fontWeight: 'bold',
  },
  roomCardTitle: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  roomCardSub: {
    color: '#39FF14',
    fontSize: 11,
    marginTop: 2,
  },
  roomHostText: {
    color: '#666',
    fontSize: 10,
    marginTop: 4,
  },

  // Join Modal
  joinModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  joinModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0a0a0a',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#39FF14',
  },
  joinModalTitle: {
    color: '#39FF14',
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  joinModalSub: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  joinInput: {
    backgroundColor: '#111',
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#fff',
    fontSize: 13,
    marginBottom: 12,
  },
  joinSubmitBtn: {
    backgroundColor: '#39FF14',
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: 'center',
    marginTop: 8,
  },
  joinSubmitText: {
    color: '#000',
    fontWeight: 'bold',
    fontSize: 13,
    letterSpacing: 1,
  },

  sectionWrap: { marginBottom: 35 },
  sectionLabel: { color: '#39FF14', fontSize: 12, fontWeight: 'bold', letterSpacing: 2, marginBottom: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  bottomNav: { height: 85, backgroundColor: "#000", flexDirection: "row", justifyContent: "space-around", alignItems: "center", borderTopWidth: 1, borderTopColor: "#111", position: 'absolute', bottom: 0, width: '100%', zIndex: 999 },
  navBtn: { alignItems: 'center' },
  tabLabel: { fontSize: 10, marginTop: 4, fontWeight: 'bold' }
});
