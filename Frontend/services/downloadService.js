import { Platform, Alert } from "react-native";
import * as FileSystem from "expo-file-system";

const FRIENDLY_UNAVAILABLE_TITLE = "Episode Unavailable";
const FRIENDLY_UNAVAILABLE_MSG =
  "This episode isn't available for offline download right now. Please try again later.";

/**
 * Verifies on Web whether a media URL is playable/accessible without opening
 * raw error XML or server pages in the browser.
 */
function probeVideoElementWeb(videoUrl) {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve(false);
      return;
    }
    const probe = document.createElement("video");
    probe.preload = "metadata";
    const timer = setTimeout(() => {
      probe.src = "";
      resolve(false);
    }, 6000);

    probe.onloadedmetadata = () => {
      clearTimeout(timer);
      probe.src = "";
      resolve(true);
    };
    probe.onerror = () => {
      clearTimeout(timer);
      probe.src = "";
      resolve(false);
    };
    probe.src = videoUrl;
  });
}

/**
 * Downloads an anime episode video file safely with friendly user-facing alerts.
 * Never opens raw XML or bucket error responses in the user's browser.
 */
export const downloadEpisodeVideo = async ({
  videoUrl,
  title,
  episodeNumber,
  language = "ja",
  onProgress = () => {},
}) => {
  if (!videoUrl || typeof videoUrl !== "string" || !videoUrl.trim()) {
    Alert.alert(FRIENDLY_UNAVAILABLE_TITLE, FRIENDLY_UNAVAILABLE_MSG);
    return { success: false };
  }

  const langTag = language === "en" ? "ENG-DUB" : "JPN-SUB";
  const cleanTitle = (title || "Anime")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .toLowerCase();
  const fileName = `${cleanTitle}_ep${episodeNumber || 1}_${langTag}.mp4`;

  try {
    // 1. Web Platform Safe Download
    if (Platform.OS === "web") {
      try {
        const response = await fetch(videoUrl, { method: "GET" });
        const contentType = (response.headers.get("content-type") || "").toLowerCase();

        // Reject HTTP error statuses or XML/HTML error payloads silently before downloading
        if (
          !response.ok ||
          contentType.includes("xml") ||
          contentType.includes("text/html") ||
          contentType.includes("application/json")
        ) {
          Alert.alert(FRIENDLY_UNAVAILABLE_TITLE, FRIENDLY_UNAVAILABLE_MSG);
          return { success: false };
        }

        const totalLength = Number(response.headers.get("content-length") || 0);
        let blob;

        if (response.body && totalLength > 0) {
          const reader = response.body.getReader();
          const chunks = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.length;
            onProgress(Math.min(99, Math.round((received / totalLength) * 100)));
          }
          blob = new Blob(chunks, { type: contentType || "video/mp4" });
        } else {
          blob = await response.blob();
        }

        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);

        onProgress(100);
        Alert.alert(
          "Download Ready",
          `${fileName} has been saved to your Downloads folder.`
        );
        return { success: true, uri: fileName };
      } catch (webErr) {
        // Check if media actually exists without exposing any raw server error page
        const isPlayable = await probeVideoElementWeb(videoUrl);
        if (!isPlayable) {
          Alert.alert(FRIENDLY_UNAVAILABLE_TITLE, FRIENDLY_UNAVAILABLE_MSG);
          return { success: false };
        }

        Alert.alert(
          "Download Unavailable",
          "Direct browser download isn't supported for this stream yet. You can watch it directly in the player."
        );
        return { success: false };
      }
    }

    // 2. Native Mobile (iOS & Android) with expo-file-system
    const destinationUri = `${FileSystem.documentDirectory}${fileName}`;

    const fileInfo = await FileSystem.getInfoAsync(destinationUri);
    if (fileInfo.exists) {
      Alert.alert(
        "Already Saved",
        `This episode (${fileName}) is already saved on your device for offline viewing.`,
        [
          { text: "Re-download", onPress: () => startDownload() },
          { text: "OK", style: "cancel" },
        ]
      );
      return { success: true, uri: destinationUri, exists: true };
    }

    const startDownload = async () => {
      const downloadResumable = FileSystem.createDownloadResumable(
        videoUrl,
        destinationUri,
        {},
        (downloadProgress) => {
          const totalExpected = downloadProgress.totalBytesExpectedToWrite;
          if (totalExpected > 0) {
            const progress = Math.round(
              (downloadProgress.totalBytesWritten / totalExpected) * 100
            );
            onProgress(progress);
          }
        }
      );

      const result = await downloadResumable.downloadAsync();
      if (!result || !result.uri || (result.status && result.status >= 400)) {
        // Remove any partial error XML saved to disk
        await FileSystem.deleteAsync(destinationUri, { idempotent: true }).catch(() => {});
        Alert.alert(FRIENDLY_UNAVAILABLE_TITLE, FRIENDLY_UNAVAILABLE_MSG);
        return { success: false };
      }

      onProgress(100);
      Alert.alert(
        "Download Complete",
        `${fileName} is saved for offline viewing.`
      );
      return { success: true, uri: result.uri };
    };

    return await startDownload();
  } catch (error) {
    console.warn("[Download Service Notice]:", error?.message || error);
    Alert.alert(FRIENDLY_UNAVAILABLE_TITLE, FRIENDLY_UNAVAILABLE_MSG);
    return { success: false };
  }
};
