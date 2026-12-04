import { defineBucket } from "relkit";

const assets = defineBucket({
  id: "assets.objects",
  connection: "default",
  visibility: "private",
  maxObjectBytes: 10_000,
  allowedContentTypes: ["application/json"],
});

export default assets;
