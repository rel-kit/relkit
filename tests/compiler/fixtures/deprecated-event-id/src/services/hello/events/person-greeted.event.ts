import { defineEvent } from "relkit/events";
import { s } from "relkit/schema";

export const personGreeted = defineEvent({
  id: "hello.person-greeted",
  version: 1,
  input: s.object({ name: s.string() }),
});
