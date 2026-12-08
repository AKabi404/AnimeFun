import React, { useState, useRef, useEffect } from "react";
import { 
  View, 
  Text, 
  TextInput, 
  FlatList, 
  StyleSheet, 
  Image, 
  TouchableOpacity, 
  KeyboardAvoidingView, 
  Platform, 
  SafeAreaView,
  Modal,
  ScrollView,
  Alert
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { io } from "socket.io-client";
import { auth } from "../firebase";
import { API_BASE_URL, uploadMediaAsset } from "../services/api";

const SOCKET_URL = API_BASE_URL.replace("/api", "");

const RTC_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  ...(process.env.EXPO_PUBLIC_TURN_URL
    ? [
        {
          urls: process.env.EXPO_PUBLIC_TURN_URL,
          username: process.env.EXPO_PUBLIC_TURN_USERNAME || "",
          credential: process.env.EXPO_PUBLIC_TURN_CREDENTIAL || "",
        },
      ]
    : []),
];

const ANIME_STICKERS = [
  { id: "s1", name: "Goku SSJ", url: "https://images.unsplash.com/photo-1578632767115-351597cf2477?w=400&auto=format&fit=crop&q=80" },
  { id: "s2", name: "Tanjiro Fire", url: "https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=400&auto=format&fit=crop&q=80" },
  { id: "s3", name: "Gojo Purple", url: "https://images.unsplash.com/photo-1563089145-599997674d42?w=400&auto=format&fit=crop&q=80" },
  { id: "s4", name: "Luffy Gear 5", url: "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=400&auto=format&fit=crop&q=80" },
  { id: "s5", name: "Levi Slash", url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400&auto=format&fit=crop&q=80" },
  { id: "s6", name: "Naruto Rasengan", url: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=400&auto=format&fit=crop&q=80" },
];

const CHAT_EMOJIS = ["🔥", "⚔️", "🍿", "💖", "😂", "👏", "😱", "⚡", "🍙", "🍜", "🍥", "🎌", "🌸", "👑", "🎯", "💀"];

export default function PrivateChatScreen({ route, navigation }) {
  const { user, roomId: passedRoomId } = route.params || {};

  const currentUserId = auth.currentUser?.uid || "guest_user";
  const currentUsername = auth.currentUser?.displayName || "You";
  const currentUserAvatar = auth.currentUser?.photoURL || "https://via.placeholder.com/150/111111/39FF14?text=User";
  
  // Deterministic room ID generation
  const targetId = user?.id || user?.firebaseUid || user?._id || "guest";
  const activeRoomId = passedRoomId || [currentUserId, targetId].sort().join("_");

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [showOptionsModal, setShowOptionsModal] = useState(false);
  
  // Call Modals State
  const [activeCall, setActiveCall] = useState(null); // null | { isVideo: boolean, status: 'calling'|'connected', seconds: number }
  const [isCallMuted, setIsCallMuted] = useState(false);
  const [isCallSpeaker, setIsCallSpeaker] = useState(true);
  const [isCameraActive, setIsCameraActive] = useState(true);

  const flatListRef = useRef();
  const socketRef = useRef(null);
  const callTimerRef = useRef(null);
  const callVideoElemRef = useRef(null);
  const remoteVideoElemRef = useRef(null);
  const callMediaStreamRef = useRef(null);
  const remoteMediaStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);

  // --- FETCH HISTORY & SOCKET LIFECYCLE ---
  useEffect(() => {
    if (!user) return;

    // 1. Fetch past chat history securely
    const fetchChatHistory = async () => {
      try {
        const history = await fetchPrivateChatHistory(activeRoomId, currentUserId);
        if (history) {
          setMessages(history);
          setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 200);
        }
      } catch (error) {
        console.error("[PrivateChat] Error loading chat history:", error);
      }
    };

    fetchChatHistory();

    // 2. Connect to WebSockets
    socketRef.current = io(SOCKET_URL, {
      transports: ["websocket"],
    });

    // 3. Join the private Socket room
    socketRef.current.emit("join_room", { roomId: activeRoomId, userId: currentUserId });

    // 4. Listen for incoming private messages
    socketRef.current.on("receive_message", (incomingMsg) => {
      setMessages((prevMessages) => {
        if (prevMessages.some((m) => (m._id && m._id === incomingMsg._id) || (m.id && m.id === incomingMsg.id))) {
          return prevMessages;
        }
        return [...prevMessages, incomingMsg];
      });
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });

    // 5. Listen for incoming call notifications
    socketRef.current.on("incoming_call", (data) => {
      if (data.callerId !== currentUserId) {
        Alert.alert(
          `${data.isVideo ? "📹 Video" : "📞 Voice"} Call`,
          `${data.callerName} is calling you...`,
          [
            { text: "Decline", style: "cancel", onPress: () => socketRef.current.emit("call_ended", { roomId: activeRoomId }) },
            {
              text: "Accept",
              onPress: () => {
                startCall(data.isVideo, true);
                socketRef.current.emit("call_accepted", { roomId: activeRoomId, peerId: currentUserId });
              },
            },
          ]
        );
      }
    });

    socketRef.current.on("call_connected", () => {
      setActiveCall((prev) => (prev ? { ...prev, status: "connected" } : null));
    });

    socketRef.current.on("call_terminated", () => {
      endCall(false);
    });

    // 6. Real WebRTC SDP & ICE Candidate Signaling
    socketRef.current.on("webrtc_offer", async (data) => {
      try {
        if (typeof RTCPeerConnection === "undefined" && typeof window !== "undefined") {
          window.RTCPeerConnection = window.RTCPeerConnection || window.webkitRTCPeerConnection;
        }
        if (!peerConnectionRef.current && typeof RTCPeerConnection !== "undefined") {
          await setupPeerConnection(activeCall?.isVideo ?? false);
        }
        if (peerConnectionRef.current) {
          const SessionDesc = typeof RTCSessionDescription !== "undefined" ? RTCSessionDescription : window.RTCSessionDescription;
          await peerConnectionRef.current.setRemoteDescription(new SessionDesc(data.sdp));
          const answer = await peerConnectionRef.current.createAnswer();
          await peerConnectionRef.current.setLocalDescription(answer);
          socketRef.current.emit("webrtc_answer", { roomId: activeRoomId, sdp: answer });
        }
      } catch (err) {
        console.warn("[WebRTC Offer Error]:", err);
      }
    });

    socketRef.current.on("webrtc_answer", async (data) => {
      try {
        if (peerConnectionRef.current) {
          const SessionDesc = typeof RTCSessionDescription !== "undefined" ? RTCSessionDescription : window.RTCSessionDescription;
          await peerConnectionRef.current.setRemoteDescription(new SessionDesc(data.sdp));
        }
      } catch (err) {
        console.warn("[WebRTC Answer Error]:", err);
      }
    });

    socketRef.current.on("webrtc_ice_candidate", async (data) => {
      try {
        if (peerConnectionRef.current && data.candidate) {
          const IceCandidate = typeof RTCIceCandidate !== "undefined" ? RTCIceCandidate : window.RTCIceCandidate;
          await peerConnectionRef.current.addIceCandidate(new IceCandidate(data.candidate));
        }
      } catch (err) {
        console.warn("[WebRTC ICE Error]:", err);
      }
    });

    return () => {
      endCallMedia();
      if (socketRef.current) {
        socketRef.current.emit("leave_room", { roomId: activeRoomId });
        socketRef.current.disconnect();
      }
    };
  }, [activeRoomId, user]);

  // Guard clause if user is not passed
  if (!user) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>No user selected for chat.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // --- SEND MESSAGE ACTION ---
  const sendMessage = () => {
    if (!input.trim() || !socketRef.current) return;

    const formattedTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const messageData = {
      id: "msg_" + Date.now(),
      roomId: activeRoomId,
      text: input.trim(),
      senderId: currentUserId,
      receiverId: targetId,
      username: currentUsername,
      avatar: currentUserAvatar,
      time: formattedTime,
      messageType: "text"
    };

    socketRef.current.emit("send_message", messageData);
    setInput("");
    setShowEmojiPicker(false);
  };

  // --- SEND IMAGE / PHOTO / STICKER ---
  const sendImageMessage = (imageUrl, caption = "") => {
    if (!socketRef.current) return;

    const formattedTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const messageData = {
      id: "msg_" + Date.now(),
      roomId: activeRoomId,
      text: caption || "📷 Photo",
      image: imageUrl,
      messageType: "image",
      senderId: currentUserId,
      receiverId: targetId,
      username: currentUsername,
      avatar: currentUserAvatar,
      time: formattedTime,
    };

    socketRef.current.emit("send_message", messageData);
    setShowAttachmentModal(false);
  };

  // --- BACKBLAZE B2 ATTACHMENT UPLOADER ---
  const handleUploadAndSend = async (file, caption = "📷 Photo") => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", "chat");
      formData.append("entityId", activeRoomId);

      const res = await uploadMediaAsset(formData);
      if (res && res.url) {
        sendImageMessage(res.url, caption);
        return;
      }
    } catch (e) {
      console.warn("[Backblaze B2 Upload Notice]: Falling back to local data URL:", e.message);
    }

    // Fallback to local DataURL
    const reader = new FileReader();
    reader.onload = () => sendImageMessage(reader.result, caption);
    reader.readAsDataURL(file);
  };

  // --- CAMERA PICKER ---
  const triggerCamera = () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";
      fileInput.capture = "environment";
      fileInput.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) handleUploadAndSend(file, "📸 Camera Photo");
      };
      fileInput.click();
    } else {
      setShowAttachmentModal(true);
    }
  };

  // --- FILE / GALLERY PICKER ---
  const triggerFilePicker = () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";
      fileInput.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) handleUploadAndSend(file, file.name);
      };
      fileInput.click();
    } else {
      setShowAttachmentModal(true);
    }
  };

  // --- REAL WEBRTC PEER CONNECTION SETUP ---
  const setupPeerConnection = async (isVideo) => {
    if (typeof RTCPeerConnection === "undefined" && typeof window !== "undefined") {
      window.RTCPeerConnection = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    }

    if (typeof RTCPeerConnection === "undefined") {
      console.warn("[WebRTC Warning] RTCPeerConnection not supported in current environment");
      return null;
    }

    try {
      const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
      peerConnectionRef.current = pc;

      // ICE candidate handler
      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit("webrtc_ice_candidate", {
            roomId: activeRoomId,
            candidate: event.candidate,
          });
        }
      };

      // Remote track arrival handler
      pc.ontrack = (event) => {
        remoteMediaStreamRef.current = event.streams[0];
        if (remoteVideoElemRef.current) {
          remoteVideoElemRef.current.srcObject = event.streams[0];
          remoteVideoElemRef.current.play?.().catch(() => {});
        }
      };

      // Get local camera / audio stream
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.mediaDevices) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: isVideo,
            audio: true,
          });
          callMediaStreamRef.current = stream;
          if (callVideoElemRef.current) {
            callVideoElemRef.current.srcObject = stream;
            callVideoElemRef.current.play?.().catch(() => {});
          }
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        } catch (mediaErr) {
          console.warn("[Local Stream Warning]:", mediaErr.message);
        }
      }

      return pc;
    } catch (err) {
      console.error("[WebRTC Setup Error]:", err);
      return null;
    }
  };

  // --- VOICE & VIDEO CALLING ACTIONS ---
  const startCall = async (isVideo = false, accepted = false) => {
    setActiveCall({
      isVideo,
      status: accepted ? "connected" : "calling",
      seconds: 0,
    });

    const pc = await setupPeerConnection(isVideo);

    if (!accepted && socketRef.current) {
      socketRef.current.emit("call_user", {
        roomId: activeRoomId,
        callerId: currentUserId,
        callerName: currentUsername,
        isVideo,
      });

      if (pc) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current.emit("webrtc_offer", {
            roomId: activeRoomId,
            sdp: offer,
          });
        } catch (err) {
          console.warn("[WebRTC Create Offer Error]:", err);
        }
      }
    }

    // Start Call Duration Timer
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    callTimerRef.current = setInterval(() => {
      setActiveCall((prev) => (prev ? { ...prev, seconds: prev.seconds + 1 } : null));
    }, 1000);
  };

  const endCall = (notifyPeer = true) => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    endCallMedia();
    setActiveCall(null);
    if (notifyPeer && socketRef.current) {
      socketRef.current.emit("call_ended", { roomId: activeRoomId });
    }
  };

  const endCallMedia = () => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (callMediaStreamRef.current) {
      callMediaStreamRef.current.getTracks().forEach((track) => track.stop());
      callMediaStreamRef.current = null;
    }
    if (remoteMediaStreamRef.current) {
      remoteMediaStreamRef.current.getTracks().forEach((track) => track.stop());
      remoteMediaStreamRef.current = null;
    }
  };

  const toggleCallMic = () => {
    if (callMediaStreamRef.current) {
      callMediaStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = isCallMuted));
    }
    setIsCallMuted(!isCallMuted);
  };

  const toggleCallCamera = () => {
    if (callMediaStreamRef.current) {
      callMediaStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = !isCameraActive));
    }
    setIsCameraActive(!isCameraActive);
  };

  const formatCallTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER SECTION */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 4 }}>
          <MaterialCommunityIcons name="arrow-left" size={26} color="#39FF14" />
        </TouchableOpacity>
        
        <View style={styles.userInfo}>
          <Image source={{ uri: user.avatar || "https://via.placeholder.com/150" }} style={styles.headerAvatar} />
          <View>
            <View style={styles.nameRow}>
              <Text style={styles.userName}>{user.name || user.username}</Text>
              <View style={styles.levelBadge}>
                <MaterialCommunityIcons name="crown" size={10} color="#8e44ad" />
                <Text style={styles.levelText}>{user.level || "Lv 1"}</Text>
              </View>
            </View>
            <Text style={styles.userStatus}>{user.status || "Active now"}</Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => startCall(false)} style={styles.headActionBtn}>
            <MaterialCommunityIcons name="phone" size={20} color="#39FF14" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => startCall(true)} style={styles.headActionBtn}>
            <MaterialCommunityIcons name="video" size={22} color="#39FF14" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowOptionsModal(true)} style={styles.headActionBtn}>
            <MaterialCommunityIcons name="dots-vertical" size={22} color="white" />
          </TouchableOpacity>
        </View>
      </View>

      {/* CHAT MESSAGES */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item, index) => item._id || item.id || index.toString()}
        renderItem={({ item }) => {
          const isMine = item.senderId === currentUserId;
          return (
            <View style={[styles.msgRow, isMine ? styles.myRow : styles.theirRow]}>
              <View style={[styles.bubble, isMine ? styles.myBubble : styles.theirBubble]}>
                {item.image && (
                  <Image source={{ uri: item.image }} style={styles.msgImage} resizeMode="cover" />
                )}
                {item.text !== "📷 Photo" && item.text !== "📸 Camera Photo" && (
                  <Text style={styles.msgText}>{item.text}</Text>
                )}
              </View>
              <View style={styles.timeContainer}>
                <Text style={styles.timeText}>{item.time}</Text>
                {isMine && <MaterialCommunityIcons name="check-all" size={14} color="#39FF14" style={{ marginLeft: 4 }} />}
              </View>
            </View>
          );
        }}
        contentContainerStyle={styles.listPadding}
      />

      {/* FOOTER INFO */}
      <View style={styles.footerInfo}>
        <Text style={styles.footerLabel}>PRIVATE CHAT • END-TO-END SYNCED</Text>
      </View>

      {/* EMOJI QUICK PICKER ROW */}
      {showEmojiPicker && (
        <View style={styles.emojiRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {CHAT_EMOJIS.map((emoji) => (
              <TouchableOpacity
                key={emoji}
                style={styles.emojiButton}
                onPress={() => setInput((prev) => prev + emoji)}
              >
                <Text style={styles.emojiText}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* INPUT AREA */}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.inputArea}>
          <TouchableOpacity onPress={() => setShowEmojiPicker(!showEmojiPicker)} style={styles.iconBtn}>
            <MaterialCommunityIcons
              name={showEmojiPicker ? "keyboard" : "emoticon-outline"}
              size={24}
              color="#39FF14"
            />
          </TouchableOpacity>
          <TextInput 
            style={styles.input} 
            placeholder="Type a message..." 
            placeholderTextColor="#555"
            value={input}
            onChangeText={setInput}
            multiline
          />
          <TouchableOpacity onPress={triggerFilePicker} style={styles.iconBtn}>
            <MaterialCommunityIcons name="paperclip" size={22} color="#aaa" />
          </TouchableOpacity>
          <TouchableOpacity onPress={triggerCamera} style={styles.iconBtn}>
            <MaterialCommunityIcons name="camera" size={22} color="#39FF14" />
          </TouchableOpacity>
          <TouchableOpacity onPress={sendMessage} style={styles.sendBtn}>
            <MaterialCommunityIcons name="send" size={18} color="#000" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* ATTACHMENT / STICKER MODAL */}
      <Modal visible={showAttachmentModal} transparent animationType="slide" onRequestClose={() => setShowAttachmentModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowAttachmentModal(false)}>
          <View style={styles.attachmentCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>SHARE MEDIA & STICKERS</Text>
              <TouchableOpacity onPress={() => setShowAttachmentModal(false)}>
                <MaterialCommunityIcons name="close" size={22} color="#888" />
              </TouchableOpacity>
            </View>

            {/* Device Actions */}
            <View style={styles.attachActionsRow}>
              <TouchableOpacity style={styles.attachActionItem} onPress={triggerCamera}>
                <View style={[styles.attachIconCircle, { backgroundColor: "rgba(57, 255, 20, 0.15)" }]}>
                  <MaterialCommunityIcons name="camera" size={26} color="#39FF14" />
                </View>
                <Text style={styles.attachActionLabel}>Open Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.attachActionItem} onPress={triggerFilePicker}>
                <View style={[styles.attachIconCircle, { backgroundColor: "rgba(142, 68, 173, 0.2)" }]}>
                  <MaterialCommunityIcons name="image-multiple" size={26} color="#bb86fc" />
                </View>
                <Text style={styles.attachActionLabel}>Photo Gallery</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.stickerSectionTitle}>POPULAR ANIME STICKERS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              {ANIME_STICKERS.map((sticker) => (
                <TouchableOpacity
                  key={sticker.id}
                  style={styles.stickerCard}
                  onPress={() => sendImageMessage(sticker.url, sticker.name)}
                >
                  <Image source={{ uri: sticker.url }} style={styles.stickerImage} />
                  <Text style={styles.stickerLabel}>{sticker.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* OPTIONS MENU MODAL */}
      <Modal visible={showOptionsModal} transparent animationType="fade" onRequestClose={() => setShowOptionsModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowOptionsModal(false)}>
          <View style={styles.optionsCard}>
            <Text style={styles.optionsTitle}>CHAT SETTINGS</Text>
            
            <TouchableOpacity
              style={styles.optionRow}
              onPress={() => {
                setShowOptionsModal(false);
                Alert.alert("User Profile", `Username: ${user.name || user.username}\nStatus: ${user.status || "Active"}`);
              }}
            >
              <MaterialCommunityIcons name="account-circle-outline" size={22} color="#39FF14" />
              <Text style={styles.optionText}>View Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.optionRow}
              onPress={() => {
                setShowOptionsModal(false);
                setMessages([]);
                Alert.alert("Chat Cleared", "Local messages have been cleared.");
              }}
            >
              <MaterialCommunityIcons name="delete-outline" size={22} color="#ff4444" />
              <Text style={[styles.optionText, { color: "#ff4444" }]}>Clear Chat History</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.optionRow}
              onPress={() => {
                setShowOptionsModal(false);
                Alert.alert("User Blocked", `${user.name || user.username} has been blocked.`);
              }}
            >
              <MaterialCommunityIcons name="shield-alert-outline" size={22} color="#aaa" />
              <Text style={styles.optionText}>Block / Report User</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ACTIVE CALL MODAL (VOICE & VIDEO) */}
      <Modal visible={!!activeCall} transparent animationType="slide" onRequestClose={() => endCall(true)}>
        <SafeAreaView style={styles.callModalContainer}>
          {/* Call Header */}
          <View style={styles.callHeader}>
            <View style={styles.callBadge}>
              <MaterialCommunityIcons
                name={activeCall?.isVideo ? "video" : "phone"}
                size={16}
                color="#39FF14"
              />
              <Text style={styles.callBadgeText}>
                {activeCall?.isVideo ? "VIDEO CALL" : "VOICE CALL"}
              </Text>
            </View>
            <Text style={styles.callTimer}>
              {activeCall?.status === "connected" ? formatCallTime(activeCall?.seconds || 0) : "Calling..."}
            </Text>
          </View>

          {/* Call Video / Avatar Stage */}
          <View style={styles.callStage}>
            {activeCall?.isVideo ? (
              <View style={styles.callVideoWrapper}>
                {Platform.OS === "web" && (
                  <video
                    ref={callVideoElemRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      borderRadius: 16,
                      transform: "scaleX(-1)",
                    }}
                  />
                )}
                <View style={styles.callPeerOverlay}>
                  <Image source={{ uri: user.avatar || "https://via.placeholder.com/150" }} style={styles.callPeerAvatar} />
                  <Text style={styles.callPeerName}>{user.name || user.username}</Text>
                  <Text style={styles.callStatusSub}>
                    {activeCall?.status === "connected" ? "Connected" : "Ringing..."}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.callVoiceStage}>
                <Image source={{ uri: user.avatar || "https://via.placeholder.com/150" }} style={styles.voiceCallAvatar} />
                <Text style={styles.voiceCallName}>{user.name || user.username}</Text>
                <Text style={styles.voiceCallStatus}>
                  {activeCall?.status === "connected" ? "Live Voice Stream" : "Calling..."}
                </Text>
              </View>
            )}
          </View>

          {/* Call Controls Bar */}
          <View style={styles.callControlsRow}>
            <TouchableOpacity
              style={[styles.callControlBtn, isCallMuted && styles.callControlBtnActive]}
              onPress={toggleCallMic}
            >
              <MaterialCommunityIcons
                name={isCallMuted ? "microphone-off" : "microphone"}
                size={24}
                color={isCallMuted ? "#000" : "#fff"}
              />
            </TouchableOpacity>

            {activeCall?.isVideo && (
              <TouchableOpacity
                style={[styles.callControlBtn, !isCameraActive && styles.callControlBtnActive]}
                onPress={toggleCallCamera}
              >
                <MaterialCommunityIcons
                  name={isCameraActive ? "camera" : "camera-off"}
                  size={24}
                  color={!isCameraActive ? "#000" : "#fff"}
                />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.callControlBtn, !isCallSpeaker && styles.callControlBtnActive]}
              onPress={() => setIsCallSpeaker(!isCallSpeaker)}
            >
              <MaterialCommunityIcons
                name={isCallSpeaker ? "volume-high" : "volume-off"}
                size={24}
                color={!isCallSpeaker ? "#000" : "#fff"}
              />
            </TouchableOpacity>

            <TouchableOpacity style={styles.endCallBtn} onPress={() => endCall(true)}>
              <MaterialCommunityIcons name="phone-hangup" size={26} color="#fff" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  
  // Header
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingHorizontal: 16, 
    paddingVertical: 12, 
    backgroundColor: '#0a0a0a',
    borderBottomWidth: 1,
    borderBottomColor: '#151515'
  },
  userInfo: { flexDirection: 'row', alignItems: 'center', marginLeft: 10, flex: 1 },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#39FF14' },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  userName: { color: 'white', fontWeight: 'bold', fontSize: 15, marginLeft: 10 },
  levelBadge: { backgroundColor: '#1a1a1a', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, marginLeft: 6, flexDirection: 'row', alignItems: 'center' },
  levelText: { color: '#8e44ad', fontSize: 9, fontWeight: 'bold', marginLeft: 2 },
  userStatus: { color: '#39FF14', fontSize: 10, marginLeft: 10, fontWeight: "600" },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headActionBtn: { padding: 6, marginLeft: 6, backgroundColor: '#111', borderRadius: 8, borderWidth: 1, borderColor: '#222' },

  // List
  listPadding: { paddingHorizontal: 16, paddingVertical: 16, paddingBottom: 24 },
  msgRow: { marginBottom: 16, maxWidth: '82%' },
  myRow: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirRow: { alignSelf: 'flex-start' },
  bubble: { padding: 12, borderRadius: 16 },
  myBubble: { backgroundColor: '#0d1a0d', borderColor: '#39FF14', borderWidth: 1, borderBottomRightRadius: 2 },
  theirBubble: { backgroundColor: '#111', borderColor: '#252525', borderWidth: 1, borderBottomLeftRadius: 2 },
  msgImage: { width: 200, height: 150, borderRadius: 12, marginBottom: 6 },
  msgText: { color: '#eee', fontSize: 14, lineHeight: 20 },
  timeContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  timeText: { color: '#555', fontSize: 10 },

  // Footer Label
  footerInfo: { alignItems: 'center', paddingVertical: 6 },
  footerLabel: { color: '#333', fontSize: 9, fontWeight: 'bold', letterSpacing: 1 },

  // Emoji row
  emojiRow: {
    backgroundColor: '#0a0a0a',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: '#181818',
  },
  emojiButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  emojiText: {
    fontSize: 22,
  },

  // Input
  inputArea: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#0a0a0a', 
    paddingHorizontal: 10, 
    paddingVertical: 8, 
    marginHorizontal: 12, 
    marginBottom: 12, 
    borderRadius: 25, 
    borderWidth: 1, 
    borderColor: '#222' 
  },
  iconBtn: { padding: 6 },
  input: { flex: 1, color: 'white', paddingHorizontal: 10, fontSize: 14, maxHeight: 90 },
  sendBtn: { backgroundColor: '#39FF14', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "flex-end",
  },
  attachmentCard: {
    backgroundColor: "#0d0d0d",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.2)",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    color: "#39FF14",
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  attachActionsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 20,
  },
  attachActionItem: {
    alignItems: "center",
  },
  attachIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "#333",
  },
  attachActionLabel: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  stickerSectionTitle: {
    color: "#888",
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  stickerCard: {
    marginRight: 12,
    alignItems: "center",
  },
  stickerImage: {
    width: 80,
    height: 80,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#222",
  },
  stickerLabel: {
    color: "#aaa",
    fontSize: 10,
    marginTop: 4,
  },

  // Options Card
  optionsCard: {
    backgroundColor: "#0d0d0d",
    margin: 20,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#222",
    alignSelf: "center",
    width: "90%",
    maxWidth: 350,
  },
  optionsTitle: {
    color: "#39FF14",
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 14,
    letterSpacing: 1,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#151515",
  },
  optionText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 12,
  },

  // Call Modal
  callModalContainer: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "space-between",
  },
  callHeader: {
    padding: 20,
    alignItems: "center",
  },
  callBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(57, 255, 20, 0.15)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
  },
  callBadgeText: {
    color: "#39FF14",
    fontSize: 11,
    fontWeight: "bold",
    marginLeft: 6,
    letterSpacing: 1,
  },
  callTimer: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
    marginTop: 8,
  },
  callStage: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  callVideoWrapper: {
    width: "100%",
    height: 380,
    borderRadius: 16,
    backgroundColor: "#0d0d0d",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#222",
    position: "relative",
  },
  callPeerOverlay: {
    position: "absolute",
    bottom: 16,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.75)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#333",
  },
  callPeerAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 8,
  },
  callPeerName: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
  },
  callStatusSub: {
    color: "#39FF14",
    fontSize: 10,
    marginLeft: 6,
  },
  callVoiceStage: {
    alignItems: "center",
  },
  voiceCallAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: "#39FF14",
    marginBottom: 16,
  },
  voiceCallName: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 6,
  },
  voiceCallStatus: {
    color: "#39FF14",
    fontSize: 13,
    fontWeight: "600",
  },
  callControlsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 30,
  },
  callControlBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#1c1c1c",
    justifyContent: "center",
    alignItems: "center",
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: "#333",
  },
  callControlBtnActive: {
    backgroundColor: "#39FF14",
    borderColor: "#39FF14",
  },
  endCallBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#ff3b30",
    justifyContent: "center",
    alignItems: "center",
    marginHorizontal: 12,
  },

  // Error State
  errorContainer: { flex: 1, backgroundColor: "#000", justifyContent: 'center', alignItems: 'center' },
  errorText: { color: "#39FF14", fontSize: 16, marginBottom: 20 },
  backBtn: { backgroundColor: '#111', padding: 15, borderRadius: 10 },
  backBtnText: { color: 'white', fontWeight: 'bold' }
});