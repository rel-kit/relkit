import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const record = defineFunction({
  input: s.object({}),
  output: s.string(),
  handler: () => "recorded",
});
