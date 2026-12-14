/** Writes, reads and removes a cached price. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "catalog.getPrice",
  PUT: "catalog.setPrice",
  DELETE: "catalog.dropPrice",
});
