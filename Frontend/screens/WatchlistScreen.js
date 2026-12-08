import React, { useEffect, useState } from "react";
import { View, Text, FlatList, Image, StyleSheet, TouchableOpacity, Alert } from "react-native";
import { db, auth } from "../firebase";
import { doc, onSnapshot, updateDoc, arrayRemove } from "firebase/firestore";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import BottomNavBar from "../components/BottomNavBar";

export default function WatchlistScreen({ navigation }) {
  const [list, setList] = useState([]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const userRef = doc(db, "users", auth.currentUser.uid);
    return onSnapshot(userRef, (doc) => {
      if (doc.exists()) setList(doc.data().watchlist || []);
    });
  }, []);

  const removeFromList = async (item) => {
    const userRef = doc(db, "users", auth.currentUser.uid);
    try {
      await updateDoc(userRef, { watchlist: arrayRemove(item) });
      Alert.alert("Removed", `${item.title} removed from Watchlist.`);
    } catch (e) { console.error(e); }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.title}>MY WATCHLIST</Text>
      </View>

      <FlatList
        data={list}
        keyExtractor={(item, idx) => item.id || idx.toString()}
        contentContainerStyle={{ paddingBottom: 100 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Image source={{ uri: item.image }} style={styles.img} />
            <View style={{ flex: 1, marginLeft: 15 }}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardSub}>{item.sub}</Text>
            </View>
            <TouchableOpacity onPress={() => removeFromList(item)}>
              <MaterialCommunityIcons name="delete-outline" size={24} color="#ff4d4d" />
            </TouchableOpacity>
          </View>
        )}
      />

      <BottomNavBar activeTab="Watchlist" navigation={navigation} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", padding: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 40, marginBottom: 20 },
  title: { color: "#39FF14", fontSize: 22, fontWeight: "bold", marginLeft: 20 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0a0a0a', padding: 15, borderRadius: 15, marginBottom: 15, borderWidth: 1, borderColor: '#111' },
  img: { width: 60, height: 60, borderRadius: 10 },
  cardTitle: { color: 'white', fontWeight: 'bold' },
  cardSub: { color: '#39FF14', fontSize: 12 }
});
