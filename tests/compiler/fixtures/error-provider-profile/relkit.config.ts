import { defineApp, defineEnv, envVar } from "relkit";
import { s3 } from "@relkit/s3";

export default defineApp({
  id: "provider-profile-app",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  storage: {
    default: s3({
      endpoint: new URL("http://127.0.0.1:9000"),
      bucketName: "archive",
      region: "us-east-1",
    }),
  },
});
