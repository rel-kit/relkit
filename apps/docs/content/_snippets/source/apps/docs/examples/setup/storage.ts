/** The assets storage entry reads ASSETS_S3_* variables, else the plain S3_* names. */
import { defineApp, defineEnv } from "relkit/config";
import { s3 } from "@relkit/s3";

export default defineApp({
  env: defineEnv({}),
  storage: { assets: s3() },
});
