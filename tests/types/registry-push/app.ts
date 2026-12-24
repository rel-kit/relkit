/** An application with a job service and two push entries, one keyed `default`. */
import { inngest } from "@relkit/inngest";
import { defineApp, defineEnv } from "relkit/config";
import { fullPush, plainPush } from "./adapters.js";

const app = defineApp({
  env: defineEnv({}),
  providers: { jobs: { queue: inngest() }, push: { default: fullPush(), plain: plainPush() } },
});

export default app;
