import { defineRoute, http } from "relkit";
import { s } from "relkit/schema";

const missingTarget = {
  ref: { kind: "function", id: "missing.function" },
  input: s.object({ id: s.string() }),
  output: s.object({ ok: s.boolean() }),
};

export const GET = defineRoute({
  id: "missing.route",
  target: missingTarget,
  request: http.input({ id: http.path("id") }),
  responses: [http.success(200, missingTarget.output)],
});
