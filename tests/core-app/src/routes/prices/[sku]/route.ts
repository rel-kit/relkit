/** Writes, reads and removes a cached price. */
import { defineServiceRoutes } from "relkit/routes";
import catalog from "@app/services/catalog/service.js";

export default defineServiceRoutes(catalog, {
  GET: "getPrice",
  PUT: "setPrice",
  DELETE: "dropPrice",
});
