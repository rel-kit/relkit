/** Declares the hello service boundary and its public members. */
import { defineService } from "relkit/services";

export const hello = defineService({ functions: ["hello.greet"] });
