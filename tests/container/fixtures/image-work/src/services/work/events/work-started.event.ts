/** Published once per request to `/work`. */
import { defineEvent } from "relkit/events";
import { z } from "zod";

export const started = defineEvent({ id: "started", input: z.object({ token: z.string() }) });

declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly "work.started": typeof started;
    }
  }
}
