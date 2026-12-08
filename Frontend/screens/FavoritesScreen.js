import React, { useEffect, useState } from "react";
import { 
  View, Text, FlatList, Image, StyleSheet, 
  TouchableOpacity, Alert, ActivityIndicator 
} from "react-native";
import { db, auth } from "../firebase";
import { doc, onSnapshot, updateDoc, arrayRemove } from "firebase/firestore";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import BottomNavBar from "../components/BottomNavBar";

export default function FavoritesScreen({ navigation }) {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser) return;

    const userRef = doc(db, "users", auth.currentUser.uid);
    
    // Real-time listener to keep the list updated automatically
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        setFavorites(docSnap.data().favorites || []);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // --- REMOVE FROM FAVORITES FUNCTION ---
  const removeFromFavorites = async (item) => {
    const userRef = doc(db, "users", auth.currentUser.uid);
    try {
      await updateDoc(userRef, {
        favorites: arrayRemove(item)
      });
      Alert.alert("Removed", `${item.title} removed from Favorites.`);
    } catch (error) {
      console.error("Error removing favorite:", error);
      Alert.alert("Error", "Could not remove item. Try again.");
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#39FF14" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* HEADER WITH BACK BUTTON */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={28} color="#39FF14" />
        </TouchableOpacity>
        <Text style={styles.title}>MY FAVORITES</Text>
      </View>

      <FlatList
        data={favorites}
        keyExtractor={(item, index) => item.id ? item.id.toString() : index.toString()}
        contentContainerStyle={{ paddingBottom: 100 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Image source={{ uri: item.image || "https://placeholder.com" }} style={styles.img} />
            <View style={styles.info}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardSub}>{item.sub}</Text>
            </View>
            <TouchableOpacity 
              style={styles.deleteBtn} 
              onPress={() => removeFromFavorites(item)}
            >
              <MaterialCommunityIcons name="heart-remove" size={26} color="#ff4d4d" />
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="heart-outline" size={80} color="#222" />
            <Text style={styles.emptyText}>No favorites yet! Start liking some anime.</Text>
          </View>
        }
      />

      <BottomNavBar activeTab="Favorites" navigation={navigation} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingHorizontal: 20 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 50, marginBottom: 30 },
  title: { color: "#39FF14", fontSize: 22, fontWeight: "bold", marginLeft: 20, letterSpacing: 1 },
  
  card: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#0a0a0a', 
    padding: 15, 
    borderRadius: 15, 
    marginBottom: 15, 
    borderWidth: 1, 
    borderColor: '#111' 
  },
  img: { width: 70, height: 70, borderRadius: 10, backgroundColor: '#111' },
  info: { flex: 1, marginLeft: 15 },
  cardTitle: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  cardSub: { color: '#39FF14', fontSize: 12, marginTop: 4 },
  deleteBtn: { padding: 5 },

  emptyContainer: { alignItems: 'center', marginTop: 100 },
  emptyText: { color: "#444", fontSize: 16, marginTop: 20, textAlign: 'center' }
});
