/** Exposes the stored documents. */
import { defineService } from "relkit/services";
import deleteDocument from "./functions/delete-document.function.js";
import getDocument from "./functions/get-document.function.js";
import putDocument from "./functions/put-document.function.js";

export default defineService({ functions: { deleteDocument, getDocument, putDocument } });
