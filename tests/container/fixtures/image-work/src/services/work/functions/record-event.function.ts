/** Consumes the event durably and prints one proof line per delivery. */
import { defineEventFunction } from "relkit/events";

export const recordEvent = defineEventFunction({
  id: "work.record-event",
  event: "work.started",
  delivery: "durable",
  handler: async ({ token }) => {
    console.log(`relkit-proof event ${token}`);
  },
});
