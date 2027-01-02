/**
 * The flat constants type `relkit check` writes when two constants have the same key: the key is
 * gone, and a key that one of them has keeps its type. The import is the one the registry writes.
 */
import { defineConstants } from "relkit/app";

const billing = defineConstants({ maxItems: 1, currency: "eur" });
const orders = defineConstants({ maxItems: async () => 2, pageSize: 20 });

declare const constants: Omit<import("relkit/app").ResolvedConstants<typeof billing>, "maxItems"> &
  Omit<import("relkit/app").ResolvedConstants<typeof orders>, "maxItems">;

export const currency: "eur" = constants.currency;
export const pageSize: 20 = constants.pageSize;
// @ts-expect-error Two constants have this key, so a flat read has no single value.
export const maxItems = constants.maxItems;
