/** Declares private JSON/image assets with a five-million-byte limit for validated upload handlers. */
import { defineBucket } from "relkit/buckets";

const assets = defineBucket({
  id: "assets.objects",
  connection: "assets",
  visibility: "private",
  maxObjectBytes: 5_000_000,
  allowedContentTypes: ["application/json", "image/*"],
});

export default assets;
