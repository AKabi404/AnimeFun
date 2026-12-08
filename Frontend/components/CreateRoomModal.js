import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Switch,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Pressable,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { createWatchRoom } from "../services/api";

export default function CreateRoomModal({ visible, onClose, currentUser, onRoomCreated, animeList = [] }) {
  const [title, setTitle] = useState("");
  const [passcode, setPasscode] = useState(Math.floor(1000 + Math.random() * 9000).toString());
  const [selectedAnimeIndex, setSelectedAnimeIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const selectedAnime = animeList[selectedAnimeIndex] || {
    title: "Demon Slayer: Swordsmith Village",
    episodes: [{ title: "Episode 1", videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4" }]
  };

  const generateNewPasscode = () => {
    setPasscode(Math.floor(1000 + Math.random() * 9000).toString());
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      alert("Please enter a room title!");
      return;
    }

    if (!passcode || passcode.trim().length < 4) {
      alert("Please enter a 4-digit passcode PIN for your private room!");
      return;
    }

    try {
      setLoading(true);
      const episode = selectedAnime.episodes?.[0] || {};
      const pinToUse = passcode.trim();
      const room = await createWatchRoom({
        title: title.trim(),
        hostId: currentUser?.uid || currentUser?._id || "guest",
        isPrivate: true,
        passcode: pinToUse,
        videoTitle: `${selectedAnime.title} - ${episode.title || "Episode 1"}`,
        videoUrl: episode.videoUrl || "",
        episodeNumber: episode.episodeNumber || 1,
      });

      if (room && !room.passcode) {
        room.passcode = pinToUse;
      }

      setLoading(false);
      onRoomCreated(room);
      onClose();
    } catch (err) {
      setLoading(false);
      alert("We couldn't create the watch room right now. Please check your connection and try again.");
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.container} onPress={(e) => e.stopPropagation()}>
          {/* Modal Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <MaterialCommunityIcons name="lock-check" size={24} color="#39FF14" />
              <Text style={styles.header}>HOST PRIVATE ROOM</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <MaterialCommunityIcons name="close" size={24} color="#aaa" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subHeader}>
            Private invite-only room. Only your invited friend with the Room ID & PIN can join.
          </Text>

          {/* Room Title Input */}
          <Text style={styles.inputLabel}>ROOM TITLE</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Midnight Anime Stream 🍿"
            placeholderTextColor="#555"
            value={title}
            onChangeText={setTitle}
          />

          {/* Featured Stream Selection */}
          <Text style={styles.inputLabel}>SELECT ANIME</Text>
          <View style={styles.animeSelectBox}>
            <MaterialCommunityIcons name="movie-roll" size={20} color="#39FF14" />
            <Text style={styles.animeSelectText} numberOfLines={1}>
              {selectedAnime.title}
            </Text>
          </View>

          {/* Private Room Passcode */}
          <View style={styles.pinHeaderRow}>
            <Text style={styles.inputLabel}>4-DIGIT ROOM PIN</Text>
            <TouchableOpacity onPress={generateNewPasscode} style={styles.refreshPinBtn}>
              <MaterialCommunityIcons name="refresh" size={14} color="#39FF14" />
              <Text style={styles.refreshPinText}>RANDOM PIN</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.pinInputContainer}>
            <MaterialCommunityIcons name="shield-key" size={20} color="#39FF14" style={{ marginRight: 10 }} />
            <TextInput
              style={styles.pinInput}
              placeholder="e.g. 1234"
              placeholderTextColor="#555"
              keyboardType="numeric"
              maxLength={6}
              value={passcode}
              onChangeText={setPasscode}
            />
          </View>

          {/* Action Button */}
          <TouchableOpacity
            style={styles.createBtn}
            onPress={handleCreate}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#000" />
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <MaterialCommunityIcons name="broadcast" size={18} color="#000" style={{ marginRight: 8 }} />
                <Text style={styles.createBtnText}>LAUNCH PRIVATE ROOM</Text>
              </View>
            )}
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  container: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#0a0a0a",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  header: {
    color: "#39FF14",
    fontSize: 17,
    fontWeight: "bold",
    letterSpacing: 1,
    marginLeft: 8,
  },
  subHeader: {
    color: "#888",
    fontSize: 12,
    marginBottom: 20,
  },
  inputLabel: {
    color: "#aaa",
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#111",
    borderWidth: 1,
    borderColor: "#222",
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    color: "#fff",
    fontSize: 14,
    marginBottom: 16,
  },
  animeSelectBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#222",
    marginBottom: 16,
  },
  animeSelectText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 10,
    flex: 1,
  },
  pinHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  refreshPinBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(57, 255, 20, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.2)",
  },
  refreshPinText: {
    color: "#39FF14",
    fontSize: 10,
    fontWeight: "bold",
    marginLeft: 4,
  },
  pinInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111",
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.4)",
    borderRadius: 12,
    paddingHorizontal: 15,
    marginBottom: 16,
  },
  pinInput: {
    flex: 1,
    color: "#39FF14",
    fontSize: 16,
    fontWeight: "bold",
    letterSpacing: 3,
    paddingVertical: 12,
  },
  createBtn: {
    backgroundColor: "#39FF14",
    paddingVertical: 14,
    borderRadius: 25,
    alignItems: "center",
    marginTop: 20,
    shadowColor: "#39FF14",
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 4,
  },
  createBtnText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 14,
    letterSpacing: 1,
  },
});