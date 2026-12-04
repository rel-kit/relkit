export default defineBucket({
  id: "support.workspace",
  connection: "agent-workspace",
  visibility: "private",
  maxObjectBytes: 256_000,
  allowedContentTypes: ["text/markdown", "text/plain"],
});
