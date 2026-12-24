import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const welcome = defineNotification({
  input: s.object({ name: s.string() }),
  content: ({ name }) => ({ title: `Welcome, ${name}` }),
});
