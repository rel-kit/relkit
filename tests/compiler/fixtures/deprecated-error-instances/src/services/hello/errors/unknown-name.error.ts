import { defineError } from "relkit/functions";
import { s } from "relkit/schema";

export const unknownName = defineError({
  id: "unknownName",
  data: s.object({ name: s.string() }),
  message: "The name is unknown",
  http: { status: 404 },
});
