import { defineTool } from "relkit/tools";
import { sayHello } from "../functions/say-hello.function.js";

// The earlier form: the target is the imported function.
export const greet = defineTool({
  target: sayHello,
  description: "Greet a person by name",
  sideEffect: "read",
  approval: "never",
});
