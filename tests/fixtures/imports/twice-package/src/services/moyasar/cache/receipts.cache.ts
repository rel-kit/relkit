/** The receipt of each order. */
import { defineCache } from "relkit/cache";
import { s } from "relkit/schema";

export const receipts = defineCache({ key: s.string(), value: s.string(), defaultTtlMs: 60_000 });
