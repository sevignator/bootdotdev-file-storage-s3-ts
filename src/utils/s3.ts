import type { ApiConfig } from "../config";
import type { Video } from "../db/videos";

export function generatePresignedURL(
  cfg: ApiConfig,
  key: string,
  expireTime: number = 86400,
) {
  return cfg.s3Client.presign(key, {
    expiresIn: expireTime,
  });
}

export function dbVideoToSignedVideo(cfg: ApiConfig, video: Video) {
  if (video.videoURL) {
    console.log("Unsigned URL:", video.videoURL, "\n");
    video.videoURL = generatePresignedURL(cfg, video.videoURL);
    console.log("Signed URL:", video.videoURL, "\n");
  }

  return video;
}
