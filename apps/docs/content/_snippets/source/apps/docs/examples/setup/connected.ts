/** Connected resources with explicit variable names, the same in development and release builds. */
import { defineApp, defineEnv, env as binding } from "relkit/config";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";

export default defineApp({
  env: defineEnv({}),
  storage: {
    assets: s3({
      endpoint: binding.url("ASSETS_S3_ENDPOINT"),
      bucketName: binding.string("ASSETS_S3_BUCKET"),
      region: binding.string("ASSETS_S3_REGION"),
      credentials: {
        accessKeyId: binding.secret("ASSETS_S3_ACCESS_KEY_ID"),
        secretAccessKey: binding.secret("ASSETS_S3_SECRET_ACCESS_KEY"),
      },
      forcePathStyle: true,
    }),
  },
  cache: { requests: redis({ url: binding.secret("REQUESTS_REDIS_URL") }) },
});
