import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { auth } from "../firebase";
import { API_BASE_URL, toggleFavoriteAnime, createWatchRoom } from "../services/api";
import { downloadEpisodeVideo } from "../services/downloadService";

export default function AnimeDetailScreen({ route, navigation }) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const passedAnime = route.params?.anime;
  // Fallback for legacy parameters
  const anime = passedAnime || (route.params?.animeTitle ? {
    title: route.params.animeTitle,
    coverImage: "https://cdn.myanimelist.net/images/anime/1765/135099l.jpg",
    rating: "4.9",
    episodes: [{
      episodeNumber: 1,
      title: "Episode 1",
      videoUrl: route.params.videoSource || "",
      videoUrlEn: route.params.videoSource || "",
      videoUrlJp: route.params.videoSource || "",
    }]
  } : null);

  const currentUserId = auth.currentUser?.uid;

  const [inWatchlist, setInWatchlist] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [posterError, setPosterError] = useState(false);

  const posterUri = anime?.coverImage || anime?.image || anime?.cover || anime?.poster || "";

  useEffect(() => {
    setPosterError(false);
  }, [posterUri]);

  // Fallback demo episodes if anime object doesn't contain an array
  const episodesList = anime?.episodes || [
    {
      episodeNumber: 1,
      title: "The Beginning",
      videoUrl: "",
      videoUrlEn: "",
      videoUrlJp: "",
    },
  ];

  // Check initial Watchlist & Favorites status on screen load
  useEffect(() => {
    checkUserDataStatus();
  }, []);

  const checkUserDataStatus = async () => {
    if (!currentUserId || !anime) return;
    try {
      const res = await fetch(`${API_BASE_URL}/users/${currentUserId}`);
      if (res.ok) {
        const userData = await res.json();
        const animeIdToMatch = anime.id || anime.animeId || anime._id;

        const watchlistExists = (userData.watchlist || []).some(
          (item) => item.animeId === animeIdToMatch
        );
        const favoriteExists = (userData.favorites || []).some(
          (item) => item.animeId === animeIdToMatch
        );

        setInWatchlist(watchlistExists);
        setIsFavorite(favoriteExists);
      }
    } catch (err) {
      console.error("[AnimeDetail] Failed to check status:", err);
    }
  };

  const toggleWatchlist = async () => {
    if (!currentUserId || !anime) return;

    try {
      setLoading(true);
      const animePayload = {
        animeId: anime.id || anime.animeId || anime._id || anime.title,
        title: anime.title || anime.name,
        image: posterUri,
        rating: anime.rating || "N/A",
      };

      const res = await fetch(`${API_BASE_URL}/users/watchlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebaseUid: currentUserId,
          anime: animePayload,
        }),
      });

      if (res.ok) {
        const updatedWatchlist = await res.json();
        const exists = updatedWatchlist.some(
          (item) => item.animeId === (anime.id || anime.animeId || anime._id || anime.title)
        );
        setInWatchlist(exists);
      } else {
        Alert.alert("Notice", "Could not update your watchlist right now. Please try again.");
      }
    } catch (err) {
      Alert.alert("Connection Issue", "Unable to update your watchlist right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePlayEpisode = (episode) => {
    navigation.navigate("VideoPlayer", {
      animeTitle: anime.title || anime.name,
      episode: {
        episodeNumber: episode.episodeNumber,
        title: episode.title,
        videoUrl: episode.videoUrl,
        videoUrlEn: episode.videoUrlEn || episode.videoUrl,
        videoUrlJp: episode.videoUrlJp || episode.videoUrl,
      },
    });
  };

  const [downloadingEpId, setDownloadingEpId] = useState(null);
  const [epDownloadProgress, setEpDownloadProgress] = useState(0);

  const handleDownloadEpisode = async (episode, langChoice = "ja") => {
    const streamToDownload = langChoice === "en"
      ? (episode.videoUrlEn || episode.videoUrl)
      : (episode.videoUrlJp || episode.videoUrl);

    setDownloadingEpId(episode.episodeNumber);
    setEpDownloadProgress(0);

    await downloadEpisodeVideo({
      videoUrl: streamToDownload,
      title: anime.title || anime.name,
      episodeNumber: episode.episodeNumber,
      language: langChoice,
      onProgress: (p) => setEpDownloadProgress(p),
    });

    setDownloadingEpId(null);
  };

  const toggleFavorite = async () => {
    if (!currentUserId || !anime) return;
    try {
      setLoading(true);
      const animePayload = {
        animeId: anime.id || anime.animeId || anime._id || anime.title,
        title: anime.title || anime.name,
        image: posterUri,
        rating: typeof anime.rating === "number" ? anime.rating : 5,
      };
      const updatedFavorites = await toggleFavoriteAnime(currentUserId, animePayload);
      if (updatedFavorites) {
        const exists = updatedFavorites.some(
          (item) => item.animeId === (anime.id || anime.animeId || anime._id || anime.title)
        );
        setIsFavorite(exists);
      } else {
        Alert.alert("Notice", "Could not update favorites right now. Please try again.");
      }
    } catch (err) {
      Alert.alert("Connection Issue", "Unable to update favorites right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartWatchParty = async (episode) => {
    if (!currentUserId) {
      Alert.alert("Sign In Required", "Please log in to host a private watch party.");
      return;
    }

    const ep = episode || episodesList[0];
    const generatedPin = Math.floor(1000 + Math.random() * 9000).toString();

    try {
      setLoading(true);
      const newRoom = await createWatchRoom({
        title: `${anime.title || anime.name} Stream`,
        hostId: currentUserId,
        passcode: generatedPin,
        videoUrl: ep.videoUrlJp || ep.videoUrl,
        videoTitle: `${anime.title || anime.name} - Ep ${ep.episodeNumber}`,
        episodeNumber: ep.episodeNumber,
      });

      if (newRoom) {
        newRoom.passcode = generatedPin;
        navigation.navigate("WatchParty", { room: newRoom });
      }
    } catch (err) {
      Alert.alert(
        "Watch Party Unavailable",
        "We couldn't start your Watch Party room right now. Please check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  if (!anime) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>This anime title could not be found.</Text>
      </View>
    );
  }

  const renderActionButtons = () => (
    <View style={styles.actionRow}>
      {/* Watchlist Toggle Button */}
      <TouchableOpacity
        style={[styles.actionBtn, inWatchlist && styles.activeBtn]}
        onPress={toggleWatchlist}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#39FF14" />
        ) : (
          <>
            <MaterialCommunityIcons
              name={inWatchlist ? "bookmark-check" : "bookmark-outline"}
              size={20}
              color={inWatchlist ? "#000" : "#39FF14"}
            />
            <Text style={[styles.btnText, inWatchlist && styles.activeBtnText]}>
              {inWatchlist ? "In Watchlist" : "+ Watchlist"}
            </Text>
          </>
        )}
      </TouchableOpacity>

      {/* Watch Party Button */}
      <TouchableOpacity
        style={styles.watchPartyBtn}
        onPress={() => handleStartWatchParty(episodesList[0])}
      >
        <MaterialCommunityIcons name="television-play" size={18} color="#000" />
        <Text style={styles.watchPartyBtnText}>Watch Party</Text>
      </TouchableOpacity>

      {/* Favorite Toggle Button */}
      <TouchableOpacity
        style={styles.favBtn}
        onPress={toggleFavorite}
        disabled={loading}
      >
        <MaterialCommunityIcons
          name={isFavorite ? "heart" : "heart-outline"}
          size={22}
          color="#e74c3c"
        />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView nestedScrollEnabled>
        {/* HERO SECTION WITH CRISP UNSTRETCHED POSTER & ATMOSPHERIC BACKDROP */}
        <View style={[styles.heroContainer, isWide && styles.heroContainerWide]}>
          {posterUri && !posterError ? (
            <Image
              source={{ uri: posterUri }}
              style={styles.heroBackdrop}
              resizeMode="cover"
              blurRadius={20}
            />
          ) : null}
          <View style={styles.heroScrim} />

          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color="white" />
          </TouchableOpacity>

          <View style={[styles.heroContent, isWide && styles.heroContentWide]}>
            <View style={[styles.posterCard, isWide && styles.posterCardWide]}>
              {posterUri && !posterError ? (
                <Image
                  source={{ uri: posterUri }}
                  style={styles.posterImage}
                  resizeMode="cover"
                  onError={() => setPosterError(true)}
                />
              ) : (
                <View style={styles.posterFallback}>
                  <MaterialCommunityIcons name="movie-open-outline" size={38} color="#39FF14" />
                  <Text style={styles.posterFallbackText} numberOfLines={2}>
                    {anime.title || anime.name}
                  </Text>
                </View>
              )}
            </View>

            {isWide && (
              <View style={styles.heroMetaWide}>
                <Text style={styles.title}>{anime.title || anime.name}</Text>
                <View style={styles.metaRow}>
                  <Text style={styles.rating}>⭐ {anime.rating || "8.5"}</Text>
                  <Text style={styles.episodes}>{episodesList.length} Episodes</Text>
                  <View style={styles.langPill}><Text style={styles.langPillText}>SUB & DUB</Text></View>
                </View>
                {renderActionButtons()}
              </View>
            )}
          </View>
        </View>

        {/* DETAILS CONTENT */}
        <View style={styles.detailsContainer}>
          {!isWide && (
            <>
              <Text style={styles.title}>{anime.title || anime.name}</Text>
              <View style={styles.metaRow}>
                <Text style={styles.rating}>⭐ {anime.rating || "8.5"}</Text>
                <Text style={styles.episodes}>{episodesList.length} Episodes</Text>
                <View style={styles.langPill}><Text style={styles.langPillText}>SUB & DUB</Text></View>
              </View>
              {renderActionButtons()}
            </>
          )}

          {/* SYNOPSIS */}
          <Text style={styles.sectionHeader}>Synopsis</Text>
          <Text style={styles.description}>
            {anime.description ||
              "Experience an epic journey through intense battles, unforgettable characters, and captivating anime storylines."}
          </Text>

          {/* EPISODES LIST WITH DOWNLOAD BUTTONS */}
          <Text style={[styles.sectionHeader, { marginTop: 22 }]}>Episodes</Text>
          {episodesList.map((item, index) => {
            const isThisDownloading = downloadingEpId === item.episodeNumber;
            return (
              <View key={index.toString()} style={styles.episodeCard}>
                <TouchableOpacity
                  style={styles.episodeInfoTouch}
                  onPress={() => handlePlayEpisode(item)}
                >
                  <View style={styles.episodeInfo}>
                    <Text style={styles.episodeNumber}>Ep {item.episodeNumber}</Text>
                    <Text style={styles.episodeTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {isThisDownloading && (
                      <Text style={styles.downloadStatusText}>
                        Downloading... {epDownloadProgress}%
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>

                <View style={styles.episodeActions}>
                  <TouchableOpacity
                    style={styles.downloadIconBtn}
                    onPress={() => {
                      if (item.videoUrlEn && item.videoUrlJp && item.videoUrlEn !== item.videoUrlJp) {
                        Alert.alert(
                          `Download Ep ${item.episodeNumber}`,
                          "Choose audio language to download:",
                          [
                            { text: "🇯🇵 Japanese Sub", onPress: () => handleDownloadEpisode(item, "ja") },
                            { text: "🇺🇸 English Dub", onPress: () => handleDownloadEpisode(item, "en") },
                            { text: "Cancel", style: "cancel" },
                          ]
                        );
                      } else {
                        handleDownloadEpisode(item, "ja");
                      }
                    }}
                    disabled={isThisDownloading}
                  >
                    {isThisDownloading ? (
                      <ActivityIndicator size="small" color="#39FF14" />
                    ) : (
                      <MaterialCommunityIcons name="download-circle-outline" size={24} color="#39FF14" />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => handlePlayEpisode(item)}>
                    <MaterialCommunityIcons name="play-circle-outline" size={28} color="#39FF14" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  heroContainer: {
    width: "100%",
    minHeight: 310,
    backgroundColor: "#080808",
    position: "relative",
    overflow: "hidden",
    justifyContent: "flex-end",
    paddingTop: 64,
    paddingBottom: 22,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#141414",
  },
  heroContainerWide: {
    minHeight: 340,
    paddingTop: 72,
    paddingBottom: 28,
  },
  heroBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    height: "100%",
    opacity: 0.45,
  },
  heroScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.58)",
  },
  heroContent: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    alignItems: "center",
    zIndex: 2,
  },
  heroContentWide: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  posterCard: {
    width: 156,
    height: 220,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#111",
    borderWidth: 1.5,
    borderColor: "rgba(57, 255, 20, 0.45)",
  },
  posterCardWide: {
    width: 185,
    height: 260,
    marginRight: 26,
  },
  posterImage: {
    width: "100%",
    height: "100%",
  },
  posterFallback: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    backgroundColor: "#0d0d0d",
  },
  posterFallbackText: {
    color: "#ccc",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 8,
  },
  heroMetaWide: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backBtn: {
    position: "absolute",
    top: 20,
    left: 20,
    zIndex: 10,
    backgroundColor: "rgba(0,0,0,0.7)",
    padding: 9,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
  },
  detailsContainer: {
    padding: 20,
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
  },
  title: { color: "white", fontSize: 24, fontWeight: "bold", marginBottom: 8 },
  metaRow: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  rating: { color: "#39FF14", fontWeight: "bold", marginRight: 15 },
  episodes: { color: "#888" },
  langPill: {
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    borderWidth: 1,
    borderColor: "#39FF14",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: 12,
  },
  langPillText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
  },
  actionRow: { flexDirection: "row", alignItems: "center", marginBottom: 8, flexWrap: "wrap" },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111",
    borderColor: "#39FF14",
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 25,
    marginRight: 10,
  },
  watchPartyBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#39FF14",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 25,
    marginRight: 10,
  },
  watchPartyBtnText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 12,
    marginLeft: 6,
  },
  activeBtn: { backgroundColor: "#39FF14" },
  btnText: { color: "#39FF14", fontWeight: "bold", marginLeft: 8 },
  activeBtnText: { color: "#000" },
  favBtn: {
    backgroundColor: "#111",
    borderColor: "#222",
    borderWidth: 1,
    padding: 12,
    borderRadius: 25,
  },
  sectionHeader: { color: "white", fontSize: 16, fontWeight: "bold", marginBottom: 8 },
  description: { color: "#aaa", fontSize: 14, lineHeight: 22 },
  episodeCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0a0a0a",
    padding: 15,
    borderRadius: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#1a1a1a",
  },
  episodeInfo: { flex: 1, marginRight: 10 },
  episodeInfoTouch: { flex: 1, paddingRight: 8 },
  episodeActions: { flexDirection: "row", alignItems: "center" },
  downloadIconBtn: { marginRight: 12, padding: 4 },
  downloadStatusText: { color: "#39FF14", fontSize: 11, marginTop: 3, fontWeight: "bold" },
  episodeNumber: { color: "#39FF14", fontSize: 12, fontWeight: "bold" },
  episodeTitle: { color: "white", fontSize: 14, marginTop: 2 },
  errorContainer: { flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" },
  errorText: { color: "#39FF14", fontSize: 16 },
});
