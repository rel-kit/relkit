/** Stores, reads and removes a document. */
import { defineServiceRoutes } from "relkit/routes";
import documents from "@app/services/documents/service.js";

export default defineServiceRoutes(documents, {
  GET: "getDocument",
  PUT: "putDocument",
  DELETE: "deleteDocument",
});
