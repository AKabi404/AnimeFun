import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Share,
  Alert,
  Animated,
  useWindowDimensions,
} from "react-native";
import { Video, ResizeMode } from "expo-av";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { io } from "socket.io-client";
import { auth } from "../firebase";
import { API_BASE_URL, fetchPrivateChatHistory } from "../services/api";
import MessageBubble from "../components/MessageBubble";

const SOCKET_URL = API_BASE_URL.replace("/api", "");

export default function WatchPartyScreen({ route, navigation }) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 768;
  const playerHeight = isWide
    ? Math.min(Math.max(Math.round(height * 0.48), 320), 460)
    : Math.max(Math.round((width * 9) / 16), 240);

  const { room } = route.params || {};

  const currentUserId = auth.currentUser?.uid || "guest";
  const currentUsername =
    auth.currentUser?.displayName ||
    auth.currentUser?.email?.split("@")[0] ||
    "Otaku";
  const currentUserAvatar =
    auth.currentUser?.photoURL ||
    "https://via.placeholder.com/150/111111/39FF14?text=User";

  const isHost =
    room?.host?._id === currentUserId ||
    room?.host?.firebaseUid === currentUserId ||
    room?.host === currentUserId;

  const videoRef = useRef(null);
  const socketRef = useRef(null);
  const flatListRef = useRef(null);
  const localVideoElemRef = useRef(null);
  const localMediaStreamRef = useRef(null);

  // Video State
  const defaultVideoUrl =
    room?.currentVideo?.videoUrl || "";

  const [selectedLanguage, setSelectedLanguage] = useState("ja"); // 'ja' | 'en'
  const [currentStreamUrl, setCurrentStreamUrl] = useState(defaultVideoUrl);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [videoStatus, setVideoStatus] = useState({});
  const [videoError, setVideoError] = useState(!defaultVideoUrl);
  const [isSyncing, setIsSyncing] = useState(false);

  // Live Camera & Mic State (2-user video communication)
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isMicActive, setIsMicActive] = useState(false);
  const [peerCameraActive, setPeerCameraActive] = useState(false);
  const [peerMicActive, setPeerMicActive] = useState(false);
  const [peerName, setPeerName] = useState("Watch Buddy");
  const [showPip, setShowPip] = useState(true);

  // Floating Reactions State
  const [activeReactions, setActiveReactions] = useState([]);

  // Chat State
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState("");
  const [memberNotification, setMemberNotification] = useState("");
  const [copiedPin, setCopiedPin] = useState(false);

  useEffect(() => {
    if (!room?._id) return;

    // 1. Fetch Room Chat History
    const loadHistory = async () => {
      try {
        const history = await fetchPrivateChatHistory(room._id, currentUserId);
        setMessages(history);
      } catch (err) {
        console.error("[WatchParty] Chat history load error:", err);
      }
    };
    loadHistory();

    // 2. Connect Socket.IO
    socketRef.current = io(SOCKET_URL, {
      transports: ["websocket"],
    });

    // Join room
    socketRef.current.emit("join_room", {
      roomId: room._id,
      userId: currentUserId,
      username: currentUsername,
    });

    // Listen for chat messages
    socketRef.current.on("receive_message", (newMsg) => {
      setMessages((prev) => {
        if (prev.some((m) => (m._id && m._id === newMsg._id) || (m.id && m.id === newMsg.id))) {
          return prev;
        }
        return [...prev, newMsg];
      });
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });

    // Listen for member joins
    socketRef.current.on("user_joined", (data) => {
      setMemberNotification(data.message || "A user joined the watch party");
      if (data.username && data.username !== currentUsername) {
        setPeerName(data.username);
      }
      setTimeout(() => setMemberNotification(""), 4000);
    });

    // Listen for member leaves
    socketRef.current.on("user_left", (data) => {
      setMemberNotification(data.message || "A user left the room");
      setPeerCameraActive(false);
      setPeerMicActive(false);
      setTimeout(() => setMemberNotification(""), 4000);
    });

    // Listen for Peer Camera & Mic updates
    socketRef.current.on("peer_camera_state", (data) => {
      if (data.userId !== currentUserId) {
        setPeerCameraActive(!!data.cameraActive);
        if (data.username) setPeerName(data.username);
      }
    });

    socketRef.current.on("peer_mic_state", (data) => {
      if (data.userId !== currentUserId) {
        setPeerMicActive(!!data.micActive);
        if (data.username) setPeerName(data.username);
      }
    });

    // Listen for Live Floating Reactions
    socketRef.current.on("receive_reaction", (data) => {
      triggerReactionBubble(data.emoji, data.username);
    });

    // 3. Listen for Video Synchronization from Host (for Guests)
    socketRef.current.on("video_state_updated", async (data) => {
      if (!isHost && videoRef.current) {
        setIsSyncing(true);
        try {
          if (Math.abs((videoStatus.positionMillis || 0) / 1000 - data.currentTime) > 1.5) {
            await videoRef.current.setPositionAsync(data.currentTime * 1000);
          }
          if (data.isPlaying) {
            await videoRef.current.playAsync();
            setIsPlaying(true);
          } else {
            await videoRef.current.pauseAsync();
            setIsPlaying(false);
          }
        } catch (e) {
          // video sync catch
        } finally {
          setTimeout(() => setIsSyncing(false), 500);
        }
      }
    });

    return () => {
      // Clean up media stream
      if (localMediaStreamRef.current) {
        localMediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (socketRef.current) {
        socketRef.current.emit("leave_room", {
          roomId: room._id,
          username: currentUsername,
        });
        socketRef.current.disconnect();
      }
    };
  }, [room?._id]);

  // Handle Local Camera Toggle
  const toggleCamera = async () => {
    const nextState = !isCameraActive;

    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.mediaDevices) {
      if (nextState) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240, facingMode: "user" },
            audio: isMicActive,
          });
          localMediaStreamRef.current = stream;
          if (localVideoElemRef.current) {
            localVideoElemRef.current.srcObject = stream;
            localVideoElemRef.current.play().catch(() => {});
          }
          setIsCameraActive(true);
        } catch (err) {
          Alert.alert("Camera Access", "Could not access device camera. Please check browser permissions.");
          setIsCameraActive(false);
          return;
        }
      } else {
        if (localMediaStreamRef.current) {
          localMediaStreamRef.current.getVideoTracks().forEach((t) => t.stop());
        }
        setIsCameraActive(false);
      }
    } else {
      // Mobile / Native fallback
      setIsCameraActive(nextState);
    }

    // Broadcast state to peer in room
    if (socketRef.current && room?._id) {
      socketRef.current.emit("camera_toggle", {
        roomId: room._id,
        userId: currentUserId,
        username: currentUsername,
        cameraActive: nextState,
      });
    }
  };

  // Handle Local Microphone Toggle
  const toggleMic = async () => {
    const nextState = !isMicActive;

    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.mediaDevices) {
      if (nextState) {
        try {
          if (!localMediaStreamRef.current) {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            localMediaStreamRef.current = stream;
          } else {
            localMediaStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = true));
          }
          setIsMicActive(true);
        } catch (err) {
          Alert.alert("Mic Access", "Could not access microphone.");
          setIsMicActive(false);
          return;
        }
      } else {
        if (localMediaStreamRef.current) {
          localMediaStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = false));
        }
        setIsMicActive(false);
      }
    } else {
      setIsMicActive(nextState);
    }

    // Broadcast state to peer in room
    if (socketRef.current && room?._id) {
      socketRef.current.emit("mic_toggle", {
        roomId: room._id,
        userId: currentUserId,
        username: currentUsername,
        micActive: nextState,
      });
    }
  };

  // Floating Reactions Handler
  const sendReaction = (emoji) => {
    triggerReactionBubble(emoji, currentUsername);
    if (socketRef.current && room?._id) {
      socketRef.current.emit("send_reaction", {
        roomId: room._id,
        emoji,
        username: currentUsername,
      });
    }
  };

  const triggerReactionBubble = (emoji, sender) => {
    const id = Date.now() + Math.random().toString();
    const anim = new Animated.Value(0);

    const newReaction = { id, emoji, sender, anim };
    setActiveReactions((prev) => [...prev.slice(-7), newReaction]);

    Animated.timing(anim, {
      toValue: 1,
      duration: 2200,
      useNativeDriver: true,
    }).start(() => {
      setActiveReactions((prev) => prev.filter((r) => r.id !== id));
    });
  };

  // Handle Host Controls
  const handleHostPlayPause = async () => {
    if (!videoRef.current) return;

    if (isPlaying) {
      await videoRef.current.pauseAsync();
      setIsPlaying(false);
      broadcastVideoSync(false, (videoStatus.positionMillis || 0) / 1000);
    } else {
      await videoRef.current.playAsync();
      setIsPlaying(true);
      broadcastVideoSync(true, (videoStatus.positionMillis || 0) / 1000);
    }
  };

  const handleHostSeek = async (secondsDelta) => {
    if (!videoRef.current) return;
    const currentMillis = videoStatus.positionMillis || 0;
    const newMillis = Math.max(0, currentMillis + secondsDelta * 1000);
    await videoRef.current.setPositionAsync(newMillis);
    broadcastVideoSync(isPlaying, newMillis / 1000);
  };

  const broadcastVideoSync = (playing, timeSeconds) => {
    if (socketRef.current && isHost) {
      socketRef.current.emit("sync_video_state", {
        roomId: room._id,
        isPlaying: playing,
        currentTime: timeSeconds,
      });
    }
  };

  // Audio / Language Toggle (Preserving Playback Timestamp)
  const toggleLanguage = async (lang) => {
    if (lang === selectedLanguage) return;
    const currentPos = videoStatus.positionMillis || 0;

    let nextUrl = defaultVideoUrl;
    if (lang === "en" && room?.currentVideo?.videoUrlEn) {
      nextUrl = room.currentVideo.videoUrlEn;
    } else if (lang === "ja" && room?.currentVideo?.videoUrlJp) {
      nextUrl = room.currentVideo.videoUrlJp;
    }

    setVideoError(!nextUrl);
    setSelectedLanguage(lang);
    setCurrentStreamUrl(nextUrl);

    // Reapply position after source update
    setTimeout(async () => {
      try {
        if (videoRef.current && currentPos > 0) {
          await videoRef.current.setPositionAsync(currentPos);
          if (isPlaying) await videoRef.current.playAsync();
        }
      } catch (err) {
        console.log("Language switch position restore:", err);
      }
    }, 400);
  };

  // Send Message inside Watch Room
  const sendMessage = () => {
    if (!inputMessage.trim() || !socketRef.current) return;

    const timeString = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const msgPayload = {
      roomId: room._id,
      senderId: currentUserId,
      username: currentUsername,
      avatar: currentUserAvatar,
      text: inputMessage.trim(),
      time: timeString,
    };

    socketRef.current.emit("send_message", msgPayload);
    setInputMessage("");
  };

  const copyRoomCredentials = () => {
    const textToCopy = `Room ID: ${room._id} | PIN: ${room.passcode || "1234"}`;
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy);
      setCopiedPin(true);
      setTimeout(() => setCopiedPin(false), 3000);
    } else {
      Share.share({
        message: `Join my private AnimeRoyale Watch Party!\nRoom ID: ${room._id}\n4-Digit PIN: ${room.passcode || "1234"}`,
      });
      setCopiedPin(true);
      setTimeout(() => setCopiedPin(false), 3000);
    }
  };

  const shareRoomId = () => {
    Share.share({
      message: `Join my private AnimeRoyale Watch Party!\nRoom ID: ${room._id}\n4-Digit PIN: ${room.passcode || "1234"}`,
    });
  };

  if (!room) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No room data provided.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Return Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* 1. TOP HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color="#39FF14" />
        </TouchableOpacity>

        <View style={styles.roomMeta}>
          <Text style={styles.roomTitle} numberOfLines={1}>
            {room.title}
          </Text>
          <View style={styles.syncBadgeRow}>
            <View style={styles.liveIndicator} />
            <Text style={styles.syncText}>
              {isSyncing ? "SYNCING..." : isHost ? "HOST CONTROLS" : "SYNCED WITH HOST"}
            </Text>
            {room.passcode && (
              <View style={styles.lockBadge}>
                <MaterialCommunityIcons name="lock" size={11} color="#000" />
                <Text style={styles.lockBadgeText}>PIN: {room.passcode}</Text>
              </View>
            )}
          </View>
        </View>

        <TouchableOpacity onPress={copyRoomCredentials} style={styles.headerActionBtn}>
          <MaterialCommunityIcons
            name={copiedPin ? "check-circle" : "content-copy"}
            size={18}
            color={copiedPin ? "#39FF14" : "#aaa"}
          />
        </TouchableOpacity>

        <TouchableOpacity onPress={shareRoomId} style={[styles.headerActionBtn, { marginLeft: 8 }]}>
          <MaterialCommunityIcons name="share-variant" size={18} color="#39FF14" />
        </TouchableOpacity>
      </View>

      {/* Member Notification Banner */}
      {memberNotification !== "" && (
        <View style={styles.notificationBanner}>
          <MaterialCommunityIcons name="bell-ring" size={14} color="#39FF14" />
          <Text style={styles.notificationText}>{memberNotification}</Text>
        </View>
      )}

      {/* 2. SYNCHRONIZED VIDEO PLAYER */}
      <View style={[styles.videoContainer, { height: playerHeight }]}>
        {videoError || !currentStreamUrl ? (
          <View style={styles.videoErrorOverlay}>
            <MaterialCommunityIcons name="video-off-outline" size={38} color="#39FF14" />
            <Text style={styles.videoErrorTitle}>Stream Temporarily Unavailable</Text>
            <Text style={styles.videoErrorSub}>
              We couldn't load this episode right now. Try switching the audio track or retrying.
            </Text>
            <TouchableOpacity
              style={styles.retryVideoBtn}
              onPress={() => {
                if (currentStreamUrl) {
                  setVideoError(false);
                  const prev = currentStreamUrl;
                  setCurrentStreamUrl("");
                  setTimeout(() => setCurrentStreamUrl(prev), 100);
                }
              }}
            >
              <Text style={styles.retryVideoBtnText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Video
            ref={videoRef}
            source={{ uri: currentStreamUrl }}
            style={styles.video}
            videoStyle={styles.videoElement}
            useNativeControls={isHost}
            resizeMode={ResizeMode.CONTAIN}
            isLooping={false}
            onError={() => setVideoError(true)}
            onPlaybackStatusUpdate={(status) => {
              setVideoStatus(() => status);
              if (status.error) {
                setVideoError(true);
              } else if (status.isLoaded) {
                setVideoError(false);
                setIsPlaying(status.isPlaying);
              }
            }}
          />
        )}

        {/* Floating Reactions Overlay */}
        <View style={styles.reactionsOverlay} pointerEvents="none">
          {activeReactions.map((r) => {
            const translateY = r.anim.interpolate({
              inputRange: [0, 1],
              outputRange: [120, -60],
            });
            const opacity = r.anim.interpolate({
              inputRange: [0, 0.2, 0.8, 1],
              outputRange: [0, 1, 1, 0],
            });
            const scale = r.anim.interpolate({
              inputRange: [0, 0.3, 1],
              outputRange: [0.6, 1.3, 1.1],
            });

            return (
              <Animated.View
                key={r.id}
                style={[
                  styles.reactionBubble,
                  {
                    opacity,
                    transform: [{ translateY }, { scale }],
                  },
                ]}
              >
                <Text style={styles.reactionEmoji}>{r.emoji}</Text>
                <Text style={styles.reactionSender}>{r.sender}</Text>
              </Animated.View>
            );
          })}
        </View>

        {/* Guest Non-Touch Overlay if Guest to prevent desync */}
        {!isHost && (
          <View style={styles.guestSyncOverlay}>
            <Text style={styles.guestOverlayText}>
              {isPlaying ? "▶ Watching in Sync" : "⏸ Paused by Host"}
            </Text>
          </View>
        )}

        {/* Live Camera Picture-In-Picture Overlay */}
        {showPip && (
          <View style={styles.cameraPipContainer}>
            {/* Local User Camera Tile */}
            <View style={[styles.pipTile, isCameraActive && styles.pipTileActive]}>
              {Platform.OS === "web" && (
                <video
                  ref={localVideoElemRef}
                  autoPlay
                  playsInline
                  muted
                  style={{
                    display: isCameraActive ? "block" : "none",
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    borderRadius: 8,
                    transform: "scaleX(-1)",
                  }}
                />
              )}
              {!isCameraActive && (
                <View style={styles.pipAvatarPlaceholder}>
                  <MaterialCommunityIcons name="camera-off" size={18} color="#666" />
                  <Text style={styles.pipLabel}>You (Cam Off)</Text>
                </View>
              )}
              {isCameraActive && (
                <View style={styles.pipBadge}>
                  <View style={styles.liveDot} />
                  <Text style={styles.pipBadgeText}>YOU</Text>
                  <MaterialCommunityIcons
                    name={isMicActive ? "microphone" : "microphone-off"}
                    size={10}
                    color={isMicActive ? "#39FF14" : "#ff4444"}
                    style={{ marginLeft: 3 }}
                  />
                </View>
              )}
            </View>

            {/* Peer Camera Tile */}
            <View style={[styles.pipTile, peerCameraActive && styles.pipTileActive, { marginTop: 6 }]}>
              {peerCameraActive ? (
                <View style={styles.pipPeerActiveView}>
                  <MaterialCommunityIcons name="account-eye" size={24} color="#39FF14" />
                  <Text style={styles.pipPeerName}>{peerName}</Text>
                </View>
              ) : (
                <View style={styles.pipAvatarPlaceholder}>
                  <MaterialCommunityIcons name="account-outline" size={18} color="#555" />
                  <Text style={styles.pipLabel}>{peerName}</Text>
                </View>
              )}
              <View style={styles.pipBadge}>
                <View style={[styles.liveDot, { backgroundColor: peerCameraActive ? "#39FF14" : "#555" }]} />
                <Text style={styles.pipBadgeText}>{peerName.slice(0, 6)}</Text>
                <MaterialCommunityIcons
                  name={peerMicActive ? "microphone" : "microphone-off"}
                  size={10}
                  color={peerMicActive ? "#39FF14" : "#ff4444"}
                  style={{ marginLeft: 3 }}
                />
              </View>
            </View>
          </View>
        )}
      </View>

      {/* 3. AUDIO LANGUAGE & PLAYBACK CONTROLS */}
      <View style={styles.controlsBar}>
        {/* Dual Language Switcher */}
        <View style={styles.languageContainer}>
          <Text style={styles.langLabel}>AUDIO:</Text>
          <TouchableOpacity
            style={[styles.langBtn, selectedLanguage === "ja" && styles.langBtnActive]}
            onPress={() => toggleLanguage("ja")}
          >
            <Text style={[styles.langBtnText, selectedLanguage === "ja" && styles.langBtnTextActive]}>
              🇯🇵 JPN
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.langBtn, selectedLanguage === "en" && styles.langBtnActive]}
            onPress={() => toggleLanguage("en")}
          >
            <Text style={[styles.langBtnText, selectedLanguage === "en" && styles.langBtnTextActive]}>
              🇺🇸 ENG
            </Text>
          </TouchableOpacity>
        </View>

        {/* Host Play/Pause/Seek Controls */}
        {isHost ? (
          <View style={styles.hostControlRow}>
            <TouchableOpacity style={styles.seekBtn} onPress={() => handleHostSeek(-10)}>
              <MaterialCommunityIcons name="rewind-10" size={20} color="#39FF14" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.playPauseBtn} onPress={handleHostPlayPause}>
              <MaterialCommunityIcons
                name={isPlaying ? "pause" : "play"}
                size={22}
                color="#000"
              />
            </TouchableOpacity>

            <TouchableOpacity style={styles.seekBtn} onPress={() => handleHostSeek(10)}>
              <MaterialCommunityIcons name="fast-forward-10" size={20} color="#39FF14" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.guestStatusBadge}>
            <MaterialCommunityIcons name="sync" size={14} color="#39FF14" />
            <Text style={styles.guestStatusText}>In Sync with Host</Text>
          </View>
        )}
      </View>

      {/* 4. LIVE 2-USER CAMERA & MIC COMMUNICATION BAR */}
      <View style={styles.communicationBar}>
        <View style={styles.commActions}>
          <TouchableOpacity
            style={[styles.commBtn, isCameraActive && styles.commBtnActive]}
            onPress={toggleCamera}
          >
            <MaterialCommunityIcons
              name={isCameraActive ? "camera" : "camera-off"}
              size={18}
              color={isCameraActive ? "#000" : "#fff"}
            />
            <Text style={[styles.commBtnText, isCameraActive && styles.commBtnTextActive]}>
              {isCameraActive ? "CAM ON" : "CAM OFF"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.commBtn, isMicActive && styles.commBtnActive]}
            onPress={toggleMic}
          >
            <MaterialCommunityIcons
              name={isMicActive ? "microphone" : "microphone-off"}
              size={18}
              color={isMicActive ? "#000" : "#fff"}
            />
            <Text style={[styles.commBtnText, isMicActive && styles.commBtnTextActive]}>
              {isMicActive ? "MIC LIVE" : "MUTED"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.commIconOnlyBtn}
            onPress={() => setShowPip(!showPip)}
          >
            <MaterialCommunityIcons
              name={showPip ? "picture-in-picture-bottom-right" : "picture-in-picture-bottom-right-outline"}
              size={20}
              color={showPip ? "#39FF14" : "#666"}
            />
          </TouchableOpacity>
        </View>

        {/* Quick Floating Reaction Buttons */}
        <View style={styles.reactionBar}>
          {["🔥", "⚔️", "🍿", "💖", "😂", "👏"].map((emoji) => (
            <TouchableOpacity
              key={emoji}
              style={styles.reactionBtn}
              onPress={() => sendReaction(emoji)}
            >
              <Text style={styles.reactionBtnEmoji}>{emoji}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 5. LIVE IN-ROOM CHAT */}
      <View style={styles.chatSectionHeader}>
        <MaterialCommunityIcons name="chat-processing" size={16} color="#39FF14" />
        <Text style={styles.chatSectionTitle}>PRIVATE CHAT</Text>
        <TouchableOpacity onPress={copyRoomCredentials} style={styles.roomIdTagContainer}>
          <MaterialCommunityIcons name="shield-key" size={12} color="#39FF14" />
          <Text style={styles.roomIdTag}>ID: {room._id?.slice(-6).toUpperCase()}</Text>
          {room.passcode && <Text style={styles.pinTag}>PIN: {room.passcode}</Text>}
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item, index) => item._id || item.id || index.toString()}
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            isMine={item.senderId === currentUserId}
            showAvatar={true}
          />
        )}
        contentContainerStyle={styles.chatList}
        ListEmptyComponent={
          <View style={styles.emptyChat}>
            <MaterialCommunityIcons name="party-popper" size={28} color="#39FF14" style={{ marginBottom: 6 }} />
            <Text style={styles.emptyChatTitle}>Private Watch Party Active</Text>
            <Text style={styles.emptyChatText}>Turn on camera & mic or send a message to start chatting! 🍿</Text>
          </View>
        }
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      {/* 6. INPUT BOX */}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.inputArea}>
          <TextInput
            style={styles.input}
            placeholder="Type message to watch buddy..."
            placeholderTextColor="#555"
            value={inputMessage}
            onChangeText={setInputMessage}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
            <MaterialCommunityIcons name="send" size={18} color="#000" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#0a0a0a",
    borderBottomWidth: 1,
    borderBottomColor: "#151515",
  },
  backButton: {
    padding: 4,
  },
  roomMeta: {
    flex: 1,
    marginHorizontal: 12,
  },
  roomTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "bold",
  },
  syncBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  liveIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#39FF14",
    marginRight: 6,
  },
  syncText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  lockBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#39FF14",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginLeft: 8,
  },
  lockBadgeText: {
    color: "#000",
    fontSize: 9,
    fontWeight: "900",
    marginLeft: 2,
  },
  headerActionBtn: {
    padding: 6,
    backgroundColor: "#111",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#222",
  },
  notificationBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(57, 255, 20, 0.15)",
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(57, 255, 20, 0.3)",
  },
  notificationText: {
    color: "#39FF14",
    fontSize: 11,
    fontWeight: "600",
    marginLeft: 6,
  },
  videoContainer: {
    width: "100%",
    minHeight: 240,
    backgroundColor: "#050505",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
  },
  video: {
    width: "100%",
    height: "100%",
  },
  videoElement: {
    width: "100%",
    height: "100%",
  },
  videoErrorOverlay: {
    width: "100%",
    height: "100%",
    backgroundColor: "#080808",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  videoErrorTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "bold",
    marginTop: 10,
  },
  videoErrorSub: {
    color: "#888",
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 360,
    lineHeight: 18,
  },
  retryVideoBtn: {
    marginTop: 14,
    backgroundColor: "#39FF14",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  retryVideoBtnText: {
    color: "#000",
    fontSize: 12,
    fontWeight: "bold",
  },
  reactionsOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  reactionBubble: {
    position: "absolute",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.4)",
  },
  reactionEmoji: {
    fontSize: 26,
  },
  reactionSender: {
    color: "#39FF14",
    fontSize: 9,
    fontWeight: "bold",
    marginTop: 1,
  },
  guestSyncOverlay: {
    position: "absolute",
    bottom: 8,
    left: 8,
    backgroundColor: "rgba(0,0,0,0.75)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.4)",
  },
  guestOverlayText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
  },
  cameraPipContainer: {
    position: "absolute",
    top: 8,
    right: 8,
    zIndex: 10,
  },
  pipTile: {
    width: 90,
    height: 60,
    backgroundColor: "#111",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#333",
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  pipTileActive: {
    borderColor: "#39FF14",
  },
  pipAvatarPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
  },
  pipLabel: {
    color: "#888",
    fontSize: 9,
    marginTop: 2,
  },
  pipBadge: {
    position: "absolute",
    bottom: 2,
    left: 3,
    right: 3,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    borderRadius: 4,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  liveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#39FF14",
    marginRight: 3,
  },
  pipBadgeText: {
    color: "#fff",
    fontSize: 8,
    fontWeight: "bold",
    flex: 1,
  },
  pipPeerActiveView: {
    justifyContent: "center",
    alignItems: "center",
  },
  pipPeerName: {
    color: "#39FF14",
    fontSize: 9,
    fontWeight: "bold",
    marginTop: 2,
  },
  controlsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0a0a0a",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#111",
  },
  languageContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  langLabel: {
    color: "#666",
    fontSize: 10,
    fontWeight: "bold",
    marginRight: 6,
  },
  langBtn: {
    backgroundColor: "#111",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#222",
    marginRight: 6,
  },
  langBtnActive: {
    backgroundColor: "#39FF14",
    borderColor: "#39FF14",
  },
  langBtnText: {
    color: "#888",
    fontSize: 10,
    fontWeight: "bold",
  },
  langBtnTextActive: {
    color: "#000",
  },
  hostControlRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  seekBtn: {
    padding: 4,
    marginHorizontal: 2,
  },
  playPauseBtn: {
    backgroundColor: "#39FF14",
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 4,
  },
  guestStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  guestStatusText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "600",
    marginLeft: 4,
  },
  communicationBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#0d0d0d",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1a",
  },
  commActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  commBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#191919",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#282828",
    marginRight: 8,
  },
  commBtnActive: {
    backgroundColor: "#39FF14",
    borderColor: "#39FF14",
  },
  commBtnText: {
    color: "#aaa",
    fontSize: 10,
    fontWeight: "bold",
    marginLeft: 5,
  },
  commBtnTextActive: {
    color: "#000",
  },
  commIconOnlyBtn: {
    padding: 6,
    backgroundColor: "#161616",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#252525",
  },
  reactionBar: {
    flexDirection: "row",
    alignItems: "center",
  },
  reactionBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    marginHorizontal: 1,
  },
  reactionBtnEmoji: {
    fontSize: 16,
  },
  chatSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#080808",
    borderBottomWidth: 1,
    borderBottomColor: "#111",
  },
  chatSectionTitle: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1,
    marginLeft: 6,
    flex: 1,
  },
  roomIdTagContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.2)",
  },
  roomIdTag: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
    marginLeft: 4,
  },
  pinTag: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "bold",
    marginLeft: 6,
  },
  chatList: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
  },
  emptyChat: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 30,
  },
  emptyChatTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 4,
  },
  emptyChatText: {
    color: "#666",
    fontSize: 11,
    textAlign: "center",
    maxWidth: 240,
  },
  inputArea: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0a0a0a",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#151515",
  },
  input: {
    flex: 1,
    backgroundColor: "#111",
    color: "#fff",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 13,
    borderWidth: 1,
    borderColor: "#222",
  },
  sendBtn: {
    backgroundColor: "#39FF14",
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  errorText: {
    color: "#39FF14",
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 16,
  },
  backBtn: {
    backgroundColor: "#111",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#39FF14",
  },
  backBtnText: {
    color: "#fff",
    fontWeight: "bold",
  },
});