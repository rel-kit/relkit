import { defineMiddleware } from "relkit/routes";

/** A name no service owns: `analytics.trak`. */
export const analytics = defineMiddleware("*", "analytics.trak");
