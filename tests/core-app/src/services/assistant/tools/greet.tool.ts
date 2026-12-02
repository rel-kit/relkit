/** Offers the greeting to the agent as a read-only tool. */
import greeting from "@app/services/greeting/service.js";

export default greeting.greet.asTool({
  id: "assistant.greet",
  description: "Greet a person by name",
  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
});
