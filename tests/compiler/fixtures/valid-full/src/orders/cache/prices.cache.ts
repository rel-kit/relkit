import { defineCache } from "relkit";
import { priceKey, priceValue } from "../../platform/schemas.js";

export const prices = defineCache({
  connection: "default",
  key: priceKey,
  value: priceValue,
  defaultTtlMs: 1_000,
  maxTtlMs: 5_000,
});
