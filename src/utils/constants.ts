import { cfg } from "../config";

export const BUCKET_URL = `https://${cfg.s3Bucket}.s3.${cfg.s3Region}.amazonaws.com`;
