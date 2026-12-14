import { defineService } from "relkit/services";

export const hello = defineService({
  functions: ["hello.sayHello"],
  events: ["hello.personGreeted"],
});
