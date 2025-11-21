import { type BunRequest } from "bun";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { getBearerToken, validateJWT } from "../auth";
import { type ApiConfig } from "../config";
import { getVideo, updateVideo } from "../db/videos";
import { getVideoAspectRatio, processVideoForFastStart } from "../utils/videos";
import { BadRequestError, UserForbiddenError } from "./errors";
import { respondWithJSON } from "./json";

const VALID_MIME_TYPES = ["video/mp4"];
const MAX_UPLOAD_SIZE = 1 << 30;

export async function handlerUploadVideo(cfg: ApiConfig, req: BunRequest) {
  const { videoId } = req.params as { videoId?: string };
  if (!videoId) {
    throw new BadRequestError("Invalid video ID");
  }

  const token = getBearerToken(req.headers);
  const userID = validateJWT(token, cfg.jwtSecret);

  console.log("uploading video", videoId, "by user", userID);

  const data = await req.formData();

  const videoFile = data.get("video");
  if (!(videoFile instanceof File)) {
    throw new BadRequestError("Invalid video file.");
  }
  if (videoFile.size > MAX_UPLOAD_SIZE) {
    throw new BadRequestError(
      `video size exceed the limit of ${MAX_UPLOAD_SIZE} bytes.`,
    );
  }

  // Check the input file's MIME type
  const mediaType = videoFile.type;
  if (!VALID_MIME_TYPES.includes(mediaType)) {
    throw new BadRequestError(`The provided ${mediaType} type is invalid.`);
  }

  const fileKey = randomBytes(32).toString("base64url");
  const fileExtension = mediaType.split("/").at(-1);
  const fileName = `${fileKey}.${fileExtension}`;
  const videoPath = path.join(cfg.assetsRoot, fileName);
  const videoRecord = getVideo(cfg.db, videoId);

  // Authenticate user
  if (videoRecord?.userID !== userID) {
    throw new UserForbiddenError("You are not allowed to edit this video.");
  }

  // Store the video file in the file system
  await Bun.write(videoPath, videoFile);

  // Create a processed version of the stored video
  const processedVideoPath = await processVideoForFastStart(videoPath);

  // Delete the original video file
  await Bun.file(videoPath).delete();

  // Get the video file's aspect ratio
  const aspectRatio = await getVideoAspectRatio(processedVideoPath);

  // Store the processed video file in object storage
  const bucketKey = `${aspectRatio}/${fileName}`;
  const bucketFile = cfg.s3Client.file(bucketKey);
  await bucketFile.write(Bun.file(processedVideoPath), {
    type: "video/mp4",
  });

  // Update the video record with the new URL
  videoRecord.videoURL = `https://${cfg.s3CfDistribution}/${bucketKey}`;
  updateVideo(cfg.db, videoRecord);

  return respondWithJSON(200, null);
}
