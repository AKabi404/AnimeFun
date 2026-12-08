import React from "react";
import { View, StyleSheet, ImageBackground } from "react-native";

const BG_IMAGE = require("../assets/signup-bg.png");

export default function AnimeBackground() {
  return (
    <ImageBackground
      source={BG_IMAGE}
      style={styles.image}
      resizeMode="cover"
    >
      <View style={styles.darkOverlay} />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  image: {
    ...StyleSheet.absoluteFillObject,
  },
  darkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
});
