/**
 * Backblaze B2 S3-Compatible Object Storage Configuration
 *
 * Anime posters, banners, episodes, user avatars, and chat media are stored
 * in Backblaze B2 using the AWS SDK v3 S3-compatible API.
 */

const B2_CONFIG = {
  region: (process.env.B2_REGION || "").trim(),
  bucketName: (process.env.B2_BUCKET_NAME || "").trim(),
  endpoint: (process.env.B2_ENDPOINT || "").trim(),
  applicationKeyId: (process.env.B2_APPLICATION_KEY_ID || "").trim(),
  applicationKey: (process.env.B2_APPLICATION_KEY || "").trim(),
  publicBaseUrl: (process.env.B2_PUBLIC_BASE_URL || "").trim().replace(/\/$/, ""),
};

/**
 * Generate a Backblaze B2 object URL for an episode key
 * @param {string} animeSlug - e.g. "demon-slayer"
 * @param {number} episodeNumber - e.g. 1
 * @param {string} language - "en" or "ja"
 * @returns {string} Object URL
 */
const getStreamUrl = (animeSlug, episodeNumber, language = "ja") => {
  const key = `anime/${animeSlug}/episodes/ep-${episodeNumber}-${language}.mp4`;
  if (B2_CONFIG.publicBaseUrl) {
    return `${B2_CONFIG.publicBaseUrl}/${key}`;
  }
  const region = B2_CONFIG.region || "us-west-004";
  const bucket = B2_CONFIG.bucketName || "animeroyale-media";
  return `https://${bucket}.s3.${region}.backblazeb2.com/${key}`;
};

module.exports = {
  B2_CONFIG,
  getStreamUrl,
};
