import { defineTool } from "relkit/tools";

export const privateLookup = defineTool({
  id: "hello.privateLookup",
  target: "hello.greet",
  description: "Read a greeting inside this app only",

  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
  mcp: false,
});
