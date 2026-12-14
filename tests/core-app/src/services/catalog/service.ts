/** Exposes the cached prices. */
import { defineService } from "relkit/services";

export const catalog = defineService({
  functions: ["catalog.dropPrice", "catalog.getPrice", "catalog.setPrice"],
});
