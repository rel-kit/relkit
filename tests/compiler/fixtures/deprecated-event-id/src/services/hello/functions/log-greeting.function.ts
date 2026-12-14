import { defineEventFunction } from "relkit/events";

export const logGreeting = defineEventFunction({
  // The earlier form: the event's stored ID, where its name is hello.personGreeted.
  event: "hello.person-greeted",
  delivery: "ephemeral",
  handler: async () => {},
});
