/** Exposes the stored documents. */
import { defineService } from "relkit/services";

export const documents = defineService({
  functions: ["documents.deleteDocument", "documents.get", "documents.put"],
});
