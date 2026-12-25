/** An application with a job service and three push entries, one keyed `default`. */
import { inngest } from "@relkit/inngest";
import { defineApp, defineEnv } from "relkit/config";
import { fullPush, plainPush, widePush } from "./adapters.js";

const app = defineApp({
  env: defineEnv({}),
  providers: {
    jobs: { queue: inngest() },
    push: { default: fullPush(), plain: plainPush(), wide: widePush() },
  },
});

export default app;
