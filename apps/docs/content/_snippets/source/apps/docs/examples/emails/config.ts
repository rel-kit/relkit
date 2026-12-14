/** One email entry: Resend reads RESEND_API_KEY and sends from the default sender. */
import { defineApp, defineEnv } from "relkit/config";
import { resend } from "@relkit/resend";

export default defineApp({
  env: defineEnv({}),
  providers: { email: { default: resend({ from: "Shop <shop@example.com>" }) } },
});
