import { defineService } from "relkit/services";
import { sayHello } from "./functions/say-hello.function.js";

export const hello = defineService({ functions: { sayHello } });
