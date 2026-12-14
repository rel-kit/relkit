import { defineEvent } from "relkit";
import { s } from "relkit/schema";

export const created = defineEvent({
  id: "created",
  version: 1,
  input: s.object({ id: s.string() }),
});
