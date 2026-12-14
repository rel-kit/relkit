/** Exposes the hello function as a read-only greeting tool with its existing two-second timeout. */
import { defineTool } from "relkit/tools";

export const lookup = defineTool({
  target: "hello.greet",
  description: "Read a greeting for a supplied name",

  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
});
