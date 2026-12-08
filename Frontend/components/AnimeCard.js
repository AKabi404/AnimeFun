import React, { useState, useEffect } from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function AnimeCard({ item, width, onPress, onBookmark, isBookmarked }) {
  const ratingVal = typeof item.rating === "number" ? item.rating : parseFloat(item.rating) || 4.8;
  const resolvedUri = item.coverImage || item.image || item.poster || "";

  const [imageUri, setImageUri] = useState(resolvedUri);
  const [imageFailed, setImageFailed] = useState(!resolvedUri);

  // Sync image state cleanly when catalog updates or filters change
  useEffect(() => {
    setImageUri(resolvedUri);
    setImageFailed(!resolvedUri);
  }, [resolvedUri]);

  const subText =
    item.sub ||
    (item.episodes?.length
      ? `${item.episodes.length} Episode${item.episodes.length === 1 ? "" : "s"}`
      : item.genres?.[0] || "Anime");

  return (
    <TouchableOpacity
      style={[styles.card, { width: width || "48%" }]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      <View style={styles.imageContainer}>
        {!imageFailed && imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.image}
            resizeMode="cover"
            onError={() => {
              // Try alternate image property before showing artwork placeholder
              if (item.bannerImage && imageUri !== item.bannerImage) {
                setImageUri(item.bannerImage);
              } else {
                setImageFailed(true);
              }
            }}
          />
        ) : (
          <View style={styles.fallbackPoster}>
            <MaterialCommunityIcons name="movie-open-outline" size={32} color="#39FF14" />
            <Text style={styles.fallbackTitle} numberOfLines={2}>
              {item.title}
            </Text>
          </View>
        )}

        {/* Top Badges */}
        <View style={styles.badgeContainer}>
          <View style={styles.languageBadge}>
            <Text style={styles.languageBadgeText}>SUB | DUB</Text>
          </View>

          {onBookmark && (
            <TouchableOpacity
              style={styles.bookmarkBtn}
              onPress={(e) => {
                e.stopPropagation();
                onBookmark(item);
              }}
            >
              <MaterialCommunityIcons
                name={isBookmarked ? "bookmark-check" : "bookmark-plus-outline"}
                size={18}
                color={isBookmarked ? "#39FF14" : "#fff"}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Rating Floating Tag */}
        <View style={styles.ratingTag}>
          <MaterialCommunityIcons name="star" size={12} color="#39FF14" />
          <Text style={styles.ratingTagText}>{ratingVal.toFixed(1)}</Text>
        </View>
      </View>

      {/* Card Info */}
      <View style={styles.cardInfo}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.cardSub} numberOfLines={1}>
          {subText}
        </Text>
        <View style={styles.starRow}>
          {[1, 2, 3, 4, 5].map((s) => (
            <MaterialCommunityIcons
              key={s}
              name="star"
              size={13}
              color={s <= Math.round(ratingVal) ? "#39FF14" : "#222"}
            />
          ))}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#050505",
    borderRadius: 15,
    padding: 10,
    borderWidth: 1,
    borderColor: "#1a1a1a",
    marginBottom: 10,
  },
  imageContainer: {
    height: 185,
    borderRadius: 12,
    backgroundColor: "#111",
    overflow: "hidden",
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  fallbackPoster: {
    width: "100%",
    height: "100%",
    backgroundColor: "#0d0d0d",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  fallbackTitle: {
    color: "#ccc",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 8,
  },
  badgeContainer: {
    position: "absolute",
    top: 8,
    left: 8,
    right: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  languageBadge: {
    backgroundColor: "rgba(0,0,0,0.8)",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.4)",
  },
  languageBadgeText: {
    color: "#39FF14",
    fontSize: 9,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  bookmarkBtn: {
    backgroundColor: "rgba(0,0,0,0.7)",
    padding: 6,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  ratingTag: {
    position: "absolute",
    bottom: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.85)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(57, 255, 20, 0.3)",
  },
  ratingTagText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
    marginLeft: 3,
  },
  cardInfo: {
    marginTop: 8,
  },
  cardTitle: {
    color: "white",
    fontSize: 13,
    fontWeight: "bold",
  },
  cardSub: {
    color: "#888",
    fontSize: 11,
    marginVertical: 3,
  },
  starRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
});
