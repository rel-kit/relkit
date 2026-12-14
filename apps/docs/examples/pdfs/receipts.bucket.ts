/** The private bucket that keeps rendered invoices. */
import { defineBucket } from "relkit/buckets";

export const receipts = defineBucket({
  visibility: "private",
  allowedContentTypes: ["application/pdf"],
});
