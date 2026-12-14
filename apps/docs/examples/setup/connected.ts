/** Connected resources with explicit variable names, the same in development and release builds. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";

export default defineApp({
  env: defineEnv({}),
  storage: {
    assets: s3({
      endpoint: envVar.url("ASSETS_S3_ENDPOINT"),
      bucketName: envVar.string("ASSETS_S3_BUCKET"),
      region: envVar.string("ASSETS_S3_REGION"),
      credentials: {
        accessKeyId: envVar.secret("ASSETS_S3_ACCESS_KEY_ID"),
        secretAccessKey: envVar.secret("ASSETS_S3_SECRET_ACCESS_KEY"),
      },
      forcePathStyle: true,
    }),
  },
  cache: { requests: redis({ url: envVar.secret("REQUESTS_REDIS_URL") }) },
});
