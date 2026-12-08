import React from "react";
import { View, Text, StyleSheet, Image } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function MessageBubble({ message, isMine, showAvatar = true }) {
  const avatarUri = message.senderAvatar || message.avatar || "https://via.placeholder.com/150/111111/39FF14?text=User";
  const username = message.senderUsername || message.username || "Otaku";
  const timeStr = message.time || (message.createdAt ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "");

  return (
    <View style={[styles.wrapper, isMine ? styles.myWrapper : styles.theirWrapper]}>
      {!isMine && showAvatar && (
        <Image source={{ uri: avatarUri }} style={styles.avatar} />
      )}

      <View style={[styles.bubbleContainer, isMine ? styles.myContainer : styles.theirContainer]}>
        {!isMine && (
          <Text style={styles.senderName}>{username}</Text>
        )}

        <Text style={[styles.text, isMine ? styles.myText : styles.theirText]}>
          {message.text}
        </Text>

        <View style={styles.timeRow}>
          <Text style={styles.timeText}>{timeStr}</Text>
          {isMine && (
            <MaterialCommunityIcons
              name="check-all"
              size={13}
              color="#39FF14"
              style={{ marginLeft: 4 }}
            />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: "row",
    marginBottom: 12,
    maxWidth: "85%",
  },
  myWrapper: {
    alignSelf: "flex-end",
    flexDirection: "row-reverse",
  },
  theirWrapper: {
    alignSelf: "flex-start",
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "#39FF14",
  },
  bubbleContainer: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  myContainer: {
    backgroundColor: "#0d0d0d",
    borderWidth: 1,
    borderColor: "#39FF14",
    borderBottomRightRadius: 3,
  },
  theirContainer: {
    backgroundColor: "#12121e",
    borderWidth: 1,
    borderColor: "#7c3aed",
    borderBottomLeftRadius: 3,
  },
  senderName: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
    marginBottom: 3,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  myText: {
    color: "#ffffff",
  },
  theirText: {
    color: "#eeeeee",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
  },
  timeText: {
    color: "#666",
    fontSize: 9,
  },
});
