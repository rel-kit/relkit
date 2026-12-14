/** Offers the greeting to the agent as a read-only tool. */
import { defineTool } from "relkit/tools";

export const greet = defineTool({
  target: "greeting.greet",
  description: "Greet a person by name",
  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
});
