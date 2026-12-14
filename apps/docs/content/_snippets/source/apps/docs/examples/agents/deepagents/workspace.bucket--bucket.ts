export const workspace = defineBucket({
  connection: "agent-workspace",
  visibility: "private",
  maxObjectBytes: 256_000,
  allowedContentTypes: ["text/markdown", "text/plain"],
});
