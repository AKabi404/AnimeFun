import React, { useState, useEffect, useRef } from "react";
import { 
  View, Text, TextInput, TouchableOpacity, FlatList, 
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator 
} from "react-native";
import { io } from "socket.io-client";
import { auth } from "../firebase";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { API_BASE_URL, fetchGlobalChatHistory } from "../services/api";
import MessageBubble from "../components/MessageBubble";

const SOCKET_URL = API_BASE_URL.replace("/api", "");

export default function GlobalChatScreen({ navigation }) {
  const [message, setMessage] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const socket = useRef(null);
  const flatListRef = useRef(null);

  const currentUserId = auth.currentUser?.uid || "guest";
  const currentUsername =
    auth.currentUser?.displayName ||
    auth.currentUser?.email?.split("@")[0] ||
    "Otaku";
  const currentUserAvatar =
    auth.currentUser?.photoURL ||
    "https://via.placeholder.com/150/111111/39FF14?text=User";

  useEffect(() => {
    // 1. Fetch Chat History from MongoDB
    const loadHistory = async () => {
      try {
        const history = await fetchGlobalChatHistory();
        setChatMessages(history);
        setLoading(false);
      } catch (err) {
        console.error("Global Chat History Error:", err);
        setLoading(false);
      }
    };
    loadHistory();

    // 2. Initialize Socket Connection
    socket.current = io(SOCKET_URL, {
      transports: ["websocket"],
    });

    // 3. Join Global Chat Room
    socket.current.emit("join_room", {
      roomId: "global",
      userId: currentUserId,
      username: currentUsername,
    });

    // 4. Listen for incoming global messages
    socket.current.on("receive_message", (newMessage) => {
      setChatMessages((prev) => {
        // Prevent duplicate messages
        if (prev.some((m) => (m._id && m._id === newMessage._id) || (m.id && m.id === newMessage.id))) {
          return prev;
        }
        const updated = [...prev, newMessage];
        return updated.length > 150 ? updated.slice(updated.length - 150) : updated;
      });
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });

    return () => {
      if (socket.current) {
        socket.current.emit("leave_room", { roomId: "global", username: currentUsername });
        socket.current.disconnect();
      }
    };
  }, []);

  const sendMessage = () => {
    if (!message.trim() || !socket.current) return;

    const formattedTime = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const data = {
      roomId: "global",
      senderId: currentUserId,
      username: currentUsername,
      avatar: currentUserAvatar,
      text: message.trim(),
      time: formattedTime,
    };

    socket.current.emit("send_message", data);
    setMessage("");
  };

  const renderItem = ({ item }) => {
    const isMe = item.senderId === currentUserId || item.username === currentUsername;
    return <MessageBubble message={item} isMine={isMe} showAvatar={true} />;
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#39FF14" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="chevron-left" size={30} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>GLOBAL <Text style={{ color: "#39FF14" }}>CHAT</Text></Text>
        <MaterialCommunityIcons name="account-group" size={24} color="#39FF14" />
      </View>

      <FlatList
        ref={flatListRef}
        data={chatMessages}
        keyExtractor={(item, index) => index.toString()}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 20 }}
        // SCALING PROPS: Use these to handle thousands of users
        initialNumToRender={15}
        maxToRenderPerBatch={10}
        windowSize={5} 
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.inputArea}>
          <TextInput
            placeholder="Type a message..."
            placeholderTextColor="#444"
            style={styles.input}
            value={message}
            onChangeText={setMessage}
            multiline
          />
          <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
            <MaterialCommunityIcons name="send" size={22} color="black" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  centered: { flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 50, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: "#111" },
  headerTitle: { color: "white", fontSize: 18, fontWeight: "bold", letterSpacing: 1 },
  
  msgWrapper: { flexDirection: "row", marginBottom: 15, maxWidth: "85%" },
  myMsg: { alignSelf: "flex-end", flexDirection: "row-reverse" },
  theirMsg: { alignSelf: "flex-start" },
  
  chatAvatar: { width: 35, height: 35, borderRadius: 17.5, marginRight: 10, borderWidth: 1, borderColor: "#39FF14" },
  bubble: { padding: 12, borderRadius: 18 },
  myBubble: { backgroundColor: "#39FF14", borderBottomRightRadius: 2 },
  theirBubble: { backgroundColor: "#111", borderBottomLeftRadius: 2, borderWidth: 1, borderColor: "#222" },
  
  senderName: { color: "#39FF14", fontSize: 10, fontWeight: "bold", marginBottom: 4 },
  msgText: { fontSize: 14, lineHeight: 20 },

  inputArea: { flexDirection: "row", padding: 15, backgroundColor: "#080808", alignItems: "center", borderTopWidth: 1, borderTopColor: "#111" },
  input: { flex: 1, backgroundColor: "#111", borderRadius: 25, paddingHorizontal: 20, color: "white", minHeight: 45, maxHeight: 100, marginRight: 10, paddingTop: 12 },
  sendBtn: { backgroundColor: "#39FF14", width: 45, height: 45, borderRadius: 22.5, justifyContent: "center", alignItems: "center" }
});
