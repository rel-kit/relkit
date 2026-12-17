import { defineMiddleware } from "relkit/routes";

export const analytics = defineMiddleware("/orders/*", "posthog.track");
