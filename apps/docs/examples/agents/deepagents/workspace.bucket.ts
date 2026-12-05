/** The private bucket that holds each DeepAgents thread's files: notes, skills and memory. */
import { defineBucket } from "relkit/buckets";

// #region bucket
export default defineBucket({
  id: "support.workspace",
  connection: "agent-workspace",
  visibility: "private",
  maxObjectBytes: 256_000,
  allowedContentTypes: ["text/markdown", "text/plain"],
});
// #endregion bucket
