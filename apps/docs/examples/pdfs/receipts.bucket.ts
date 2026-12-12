/** The private bucket that keeps rendered invoices. */
import { defineBucket } from "relkit/buckets";

export default defineBucket({
  id: "orders.receipts",
  visibility: "private",
  allowedContentTypes: ["application/pdf"],
});
