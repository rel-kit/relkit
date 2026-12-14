/** The names app's `relkit.config.ts`: `providers` grouped by category, each entry under its own key. */
import { defineApp } from "relkit/config";
import { inngest } from "@relkit/inngest";
import { langchainModel } from "@relkit/langchain";
import { redis } from "@relkit/redis";
import { resend } from "@relkit/resend";
import { env } from "./platform/env.js";

// #region providers
export default defineApp({
  env,
  cache: { default: redis() },
  providers: {
    ai: {
      smart: langchainModel({ model: "openai:gpt-5" }),
      fast: langchainModel({ model: "openai:gpt-5-mini" }),
    },
    jobs: { default: inngest() },
    email: { default: resend(), marketing: resend() },
  },
});
// #endregion providers
