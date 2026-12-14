import { defineFunction } from "relkit";
import { authInput, authOutput } from "../../platform/schemas.js";

export const authorize = defineFunction({
  input: authInput,
  output: authOutput,
  handler: async (input) => ({ allowed: input.authorization.length > 0 }),
});
