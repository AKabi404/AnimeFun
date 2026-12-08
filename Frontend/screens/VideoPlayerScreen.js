import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
} from "react-native";
import { Video, ResizeMode } from "expo-av";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { downloadEpisodeVideo } from "../services/downloadService";

export default function VideoPlayerScreen({ route, navigation }) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 768;
  const playerHeight = isWide
    ? Math.min(Math.max(Math.round(height * 0.52), 340), 520)
    : Math.max(Math.round((width * 9) / 16), 240);

  const { episode, animeTitle } = route.params || {};
  const videoRef = useRef(null);

  const [status, setStatus] = useState({});
  const defaultUrl = episode?.videoUrl || "";
  const initialUrl = episode?.videoUrlJp || episode?.videoUrl || defaultUrl;
  const [currentStreamUrl, setCurrentStreamUrl] = useState(initialUrl);
  const [hasError, setHasError] = useState(!initialUrl);
  const [selectedLanguage, setSelectedLanguage] = useState("ja"); // 'ja' | 'en'
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const handleLanguageToggle = async (lang) => {
    if (lang === selectedLanguage) return;
    const currentMillis = status.positionMillis || 0;
    const wasPlaying = status.isPlaying;

    let targetUrl = defaultUrl;
    if (lang === "en") {
      targetUrl = episode?.videoUrlEn || episode?.videoUrl || defaultUrl;
    } else {
      targetUrl = episode?.videoUrlJp || episode?.videoUrl || defaultUrl;
    }

    setHasError(!targetUrl);
    setSelectedLanguage(lang);
    setCurrentStreamUrl(targetUrl);

    // Restore position after stream loads
    setTimeout(async () => {
      try {
        if (videoRef.current && currentMillis > 0) {
          await videoRef.current.setPositionAsync(currentMillis);
          if (wasPlaying) await videoRef.current.playAsync();
        }
      } catch (e) {
        // stream switch catch
      }
    }, 300);
  };

  const handleCreateWatchParty = () => {
    navigation.navigate("Home", {
      openWatchPartyWithAnime: {
        title: animeTitle || "Anime Stream",
        episodes: [episode],
      },
    });
  };

  const handleDownload = async (targetLang) => {
    const lang = targetLang || selectedLanguage;
    const streamToDownload = lang === "en"
      ? (episode?.videoUrlEn || episode?.videoUrl || currentStreamUrl)
      : (episode?.videoUrlJp || episode?.videoUrl || currentStreamUrl);

    setDownloading(true);
    setDownloadProgress(0);

    await downloadEpisodeVideo({
      videoUrl: streamToDownload,
      title: animeTitle || "Anime",
      episodeNumber: episode.episodeNumber,
      language: lang,
      onProgress: (percent) => setDownloadProgress(percent),
    });

    setDownloading(false);
  };

  if (!episode) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No video source provided.</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={26} color="#39FF14" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <Text style={styles.animeTitle} numberOfLines={1}>
            {animeTitle || "Anime Stream"}
          </Text>
          <Text style={styles.episodeTitle} numberOfLines={1}>
            Ep {episode.episodeNumber}: {episode.title}
          </Text>
        </View>

        <TouchableOpacity style={styles.partyBtn} onPress={handleCreateWatchParty}>
          <MaterialCommunityIcons name="account-group" size={20} color="#000" />
          <Text style={styles.partyBtnText}>WATCH PARTY</Text>
        </TouchableOpacity>
      </View>

      {/* VIDEO PLAYER AREA */}
      <View style={[styles.videoWrapper, { height: playerHeight }]}>
        {hasError || !currentStreamUrl ? (
          <View style={styles.videoOverlay}>
            <MaterialCommunityIcons name="video-off-outline" size={40} color="#39FF14" />
            <Text style={styles.videoErrorText}>Stream Temporarily Unavailable</Text>
            <Text style={styles.videoErrorSub}>
              We couldn't load this episode right now. Please try switching audio tracks or check back soon.
            </Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => {
                if (currentStreamUrl) {
                  setHasError(false);
                  const prev = currentStreamUrl;
                  setCurrentStreamUrl("");
                  setTimeout(() => setCurrentStreamUrl(prev), 100);
                }
              }}
            >
              <Text style={styles.retryBtnText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Video
              ref={videoRef}
              style={styles.video}
              videoStyle={styles.videoElement}
              source={{ uri: currentStreamUrl }}
              useNativeControls
              resizeMode={ResizeMode.CONTAIN}
              isLooping={false}
              onPlaybackStatusUpdate={(nextStatus) => {
                setStatus(() => nextStatus);
                if (nextStatus.error) {
                  setHasError(true);
                }
              }}
              onError={() => {
                setHasError(true);
              }}
            />

            {/* Loading Indicator Overlay (shows while video buffers) */}
            {!status.isLoaded && !hasError && (
              <View style={styles.videoOverlay}>
                <ActivityIndicator size="large" color="#39FF14" />
              </View>
            )}
          </>
        )}
      </View>

      {/* AUDIO SELECTION & QUALITY BAR */}
      <View style={styles.audioBar}>
        <View style={styles.audioControls}>
          <Text style={styles.audioLabel}>AUDIO TRACK:</Text>
          <TouchableOpacity
            style={[styles.audioPill, selectedLanguage === "ja" && styles.audioPillActive]}
            onPress={() => handleLanguageToggle("ja")}
          >
            <Text style={[styles.audioPillText, selectedLanguage === "ja" && styles.audioPillTextActive]}>
              🇯🇵 Japanese
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.audioPill, selectedLanguage === "en" && styles.audioPillActive]}
            onPress={() => handleLanguageToggle("en")}
          >
            <Text style={[styles.audioPillText, selectedLanguage === "en" && styles.audioPillTextActive]}>
              🇺🇸 English Dub
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.qualityBadge}>
          <Text style={styles.qualityText}>B2 HD 1080p</Text>
        </View>
      </View>

      {/* DOWNLOAD ACTIONS BAR */}
      <View style={styles.downloadBar}>
        <TouchableOpacity
          style={[styles.downloadBtn, downloading && styles.downloadingBtn]}
          onPress={() => handleDownload()}
          disabled={downloading}
        >
          {downloading ? (
            <>
              <ActivityIndicator size="small" color="#000" style={{ marginRight: 6 }} />
              <Text style={styles.downloadBtnText}>DOWNLOADING {downloadProgress}%</Text>
            </>
          ) : (
            <>
              <MaterialCommunityIcons name="download-circle-outline" size={20} color="#000" style={{ marginRight: 6 }} />
              <Text style={styles.downloadBtnText}>
                DOWNLOAD EPISODE ({selectedLanguage === "en" ? "ENG DUB" : "JPN SUB"})
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.downloadOptionBtn}
          onPress={() => {
            Alert.alert(
              "Download Audio Track",
              "Which language stream would you like to download?",
              [
                { text: "🇯🇵 Japanese Sub/Dub", onPress: () => handleDownload("ja") },
                { text: "🇺🇸 English Dub", onPress: () => handleDownload("en") },
                { text: "Cancel", style: "cancel" },
              ]
            );
          }}
          disabled={downloading}
        >
          <MaterialCommunityIcons name="tune" size={18} color="#39FF14" />
        </TouchableOpacity>
      </View>

      {/* DOWNLOAD PROGRESS BAR */}
      {downloading && (
        <View style={styles.downloadProgressTrack}>
          <View style={[styles.downloadProgressFill, { width: `${downloadProgress}%` }]} />
        </View>
      )}

      {/* EPISODE DETAILS */}
      <View style={styles.infoArea}>
        <Text style={styles.sectionHeader}>Episode Description</Text>
        <Text style={styles.description}>
          Now playing Episode {episode.episodeNumber}. Streaming in full high definition with dual-audio support (English & Japanese). You can download this episode for offline viewing using the download button above.
        </Text>
      </View>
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
  titleContainer: { marginLeft: 15, flex: 1 },
  animeTitle: { color: "white", fontSize: 16, fontWeight: "bold" },
  episodeTitle: { color: "#39FF14", fontSize: 12, marginTop: 2 },
  videoWrapper: {
    width: "100%",
    minHeight: 240,
    backgroundColor: "#050505",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
  },
  video: { width: "100%", height: "100%" },
  videoElement: { width: "100%", height: "100%" },
  videoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  videoErrorText: { color: "#fff", marginTop: 10, fontSize: 15, fontWeight: "bold" },
  videoErrorSub: {
    color: "#888",
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 340,
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 14,
    backgroundColor: "#39FF14",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  retryBtnText: {
    color: "#000",
    fontSize: 12,
    fontWeight: "bold",
  },
  infoArea: { padding: 20 },
  sectionHeader: { color: "white", fontSize: 16, fontWeight: "bold", marginBottom: 8 },
  description: { color: "#aaa", fontSize: 14, lineHeight: 20 },
  errorContainer: { flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" },
  errorText: { color: "#39FF14", fontSize: 16 },
  partyBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#39FF14",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  partyBtnText: {
    color: "#000",
    fontSize: 10,
    fontWeight: "bold",
    marginLeft: 4,
  },
  audioBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0a0a0a",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#111",
  },
  audioControls: {
    flexDirection: "row",
    alignItems: "center",
  },
  audioLabel: {
    color: "#666",
    fontSize: 10,
    fontWeight: "bold",
    marginRight: 6,
  },
  audioPill: {
    backgroundColor: "#111",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#222",
    marginRight: 6,
  },
  audioPillActive: {
    backgroundColor: "#39FF14",
    borderColor: "#39FF14",
  },
  audioPillText: {
    color: "#888",
    fontSize: 11,
    fontWeight: "bold",
  },
  audioPillTextActive: {
    color: "#000",
  },
  qualityBadge: {
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
  },
  qualityText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
  },
  downloadBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#070707",
    borderBottomWidth: 1,
    borderBottomColor: "#111",
  },
  downloadBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#39FF14",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginRight: 10,
  },
  downloadingBtn: {
    backgroundColor: "#22cc10",
  },
  downloadBtnText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 12,
    letterSpacing: 0.5,
  },
  downloadOptionBtn: {
    backgroundColor: "#111",
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.4)",
    padding: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  downloadProgressTrack: {
    height: 4,
    backgroundColor: "#151515",
    width: "100%",
  },
  downloadProgressFill: {
    height: "100%",
    backgroundColor: "#39FF14",
  },
});