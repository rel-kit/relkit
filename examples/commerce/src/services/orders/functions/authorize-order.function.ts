/** Supplies order middleware with a validated demonstration check for the Bearer authorization prefix. */
import { defineFunction } from "relkit/functions";
import { authorizationInput, authorizationOutput } from "../../../platform/schemas.js";

export const authorizeOrder = defineFunction({
  input: authorizationInput,
  output: authorizationOutput,
  handler: async (input) => ({ allowed: input.authorization.startsWith("Bearer ") }),
});
