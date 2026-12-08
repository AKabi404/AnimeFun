import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function BottomNavBar({ activeTab = "Home", navigation, onOpenMore }) {
  const tabs = [
    { id: "Home", label: "Home", icon: "home", screen: "Home" },
    { id: "Watchlist", label: "Watchlist", icon: "bookmark", screen: "WatchlistScreen" },
    { id: "Favorites", label: "Favorites", icon: "heart", screen: "FavoritesScreen" },
    { id: "Profile", label: "Profile", icon: "account-circle", screen: "MyProfileScreen" },
  ];

  const handleTabPress = (tab) => {
    if (activeTab === tab.id) return;
    if (navigation && tab.screen) {
      navigation.navigate(tab.screen);
    }
  };

  return (
    <View style={styles.bottomNav}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            style={styles.navBtn}
            onPress={() => handleTabPress(tab)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={tab.icon}
              size={26}
              color={isActive ? "#39FF14" : "#555"}
            />
            <Text style={[styles.tabLabel, { color: isActive ? "#39FF14" : "#555" }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}

      {/* More / Menu Button */}
      <TouchableOpacity
        style={styles.navBtn}
        onPress={() => {
          if (onOpenMore) {
            onOpenMore();
          } else if (navigation) {
            navigation.navigate("Home");
          }
        }}
        activeOpacity={0.7}
      >
        <MaterialCommunityIcons name="dots-horizontal" size={28} color="#39FF14" />
        <Text style={[styles.tabLabel, { color: "#39FF14" }]}>More</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomNav: {
    height: 75,
    backgroundColor: "#050505",
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#151515",
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    width: "100%",
    zIndex: 999,
    paddingBottom: 8,
  },
  navBtn: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
  },
  tabLabel: {
    fontSize: 10,
    marginTop: 4,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
});
