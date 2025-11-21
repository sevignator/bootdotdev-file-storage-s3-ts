import { type BunRequest } from "bun";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { getBearerToken, validateJWT } from "../auth";
import { type ApiConfig } from "../config";
import { getVideo, updateVideo } from "../db/videos";
import { BadRequestError, UserForbiddenError } from "./errors";
import { respondWithJSON } from "./json";

const VALID_MIME_TYPES = ["image/jpeg", "image/png"];
const MAX_UPLOAD_SIZE = 10 << 20;

export async function handlerUploadThumbnail(cfg: ApiConfig, req: BunRequest) {
  const { videoId } = req.params as { videoId?: string };
  if (!videoId) {
    throw new BadRequestError("Invalid video ID");
  }

  const token = getBearerToken(req.headers);
  const userID = validateJWT(token, cfg.jwtSecret);

  console.log("uploading thumbnail for video", videoId, "by user", userID);

  const data = await req.formData();
  const file = data.get("thumbnail");

  if (!(file instanceof File)) {
    throw new BadRequestError("Invalid thumbnail file.");
  }

  if (file.size > MAX_UPLOAD_SIZE) {
    throw new BadRequestError(
      `Thumbnail size exceed the limit of ${MAX_UPLOAD_SIZE} bytes.`,
    );
  }

  const mediaType = file.type;

  if (!VALID_MIME_TYPES.includes(mediaType)) {
    throw new BadRequestError(`The provided ${mediaType} type is invalid.`);
  }

  const fileExtension = mediaType.split("/").at(-1);
  const thumbnailPath = path.join(
    cfg.assetsRoot,
    `${randomBytes(32).toString("base64url")}.${fileExtension}`,
  );
  const thumbnailUrl = `http://localhost:${cfg.port}/${thumbnailPath}`;
  const video = getVideo(cfg.db, videoId);

  if (video?.userID !== userID) {
    throw new UserForbiddenError("You are not allowed to edit this video.");
  }

  await Bun.write(thumbnailPath, file);

  video.thumbnailURL = thumbnailUrl;

  updateVideo(cfg.db, video);

  return respondWithJSON(200, video);
}
