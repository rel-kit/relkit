import { defineService } from "relkit/services";

/** Lists `capture` but not the `track` middleware its middleware/ folder holds. */
export const posthog = defineService({ functions: ["posthog.capture"] });
