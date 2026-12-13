/** A self-hosted useSend: the URL and the key come from the environment. */
import { defineApp, defineEnv, env } from "relkit/config";
import { usesend } from "@relkit/usesend";

export default defineApp({
  env: defineEnv({}),
  providers: {
    email: usesend({
      apiKey: env.secret("MAIL_KEY"),
      url: env.string("MAIL_URL"),
      from: "Shop <shop@example.com>",
    }),
  },
});
