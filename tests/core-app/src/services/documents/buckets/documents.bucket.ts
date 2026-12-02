/** Holds small text documents. */
import { defineBucket } from "relkit/buckets";

export default defineBucket({
  id: "documents.objects",
  visibility: "private",
  maxObjectBytes: 1_000,
  allowedContentTypes: ["text/plain"],
});
