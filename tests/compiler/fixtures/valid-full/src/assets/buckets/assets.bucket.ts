import { defineBucket } from "relkit";

export const objects = defineBucket({
  id: "objects",
  connection: "default",
  visibility: "private",
  maxObjectBytes: 10_000,
  allowedContentTypes: ["application/json"],
});
