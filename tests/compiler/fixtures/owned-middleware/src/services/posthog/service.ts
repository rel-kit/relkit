import { defineService } from "relkit/services";

export const posthog = defineService({
  functions: ["posthog.getTenant"],
  middleware: ["posthog.track"],
});
