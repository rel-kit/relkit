/** Exposes the greeting function to agents and MCP clients as a read-only tool, naming the function. */
import { defineTool } from "relkit/tools";

export const lookup = defineTool({
  target: "hello.greet",
  description: "Read a greeting for a supplied name",
  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
});
