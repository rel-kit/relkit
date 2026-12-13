/** Amazon SES in one region, with its keys as named secrets. */
import { defineApp, defineEnv, env } from "relkit/config";
import { ses } from "@relkit/ses";

export default defineApp({
  env: defineEnv({}),
  providers: {
    email: ses({
      region: "eu-west-1",
      credentials: {
        accessKeyId: env.secret("SES_ACCESS_KEY_ID"),
        secretAccessKey: env.secret("SES_SECRET_ACCESS_KEY"),
      },
      from: "Shop <shop@example.com>",
    }),
  },
});
