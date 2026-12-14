/** Holds small text documents. */
import { defineBucket } from "relkit/buckets";

export const objects = defineBucket({
  id: "objects",
  visibility: "private",
  maxObjectBytes: 1_000,
  allowedContentTypes: ["text/plain"],
});
