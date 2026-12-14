import { defineService } from "relkit/services";

export const hello = defineService({
  functions: ["hello.sayHello"],
  tasks: ["hello.countGreetings"],
});
