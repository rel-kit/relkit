/** The JSON receipt of each paid payment, keyed by order. */
import { defineBucket } from "relkit/buckets";

export const receipts = defineBucket({
  id: "receipts",
  visibility: "private",
  maxObjectBytes: 65_536,
  allowedContentTypes: ["application/json"],
});
