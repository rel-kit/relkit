/** A self-hosted useSend: the URL and the key come from the environment. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { usesend } from "@relkit/usesend";

export default defineApp({
  env: defineEnv({}),
  providers: {
    email: {
      default: usesend({
        apiKey: envVar.secret("MAIL_KEY"),
        url: envVar.string("MAIL_URL"),
        from: "Shop <shop@example.com>",
      }),
    },
  },
});
