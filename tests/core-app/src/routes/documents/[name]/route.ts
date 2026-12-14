/** Stores, reads and removes a document. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "documents.get",
  PUT: "documents.put",
  DELETE: "documents.deleteDocument",
});
