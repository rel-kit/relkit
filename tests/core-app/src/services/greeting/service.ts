/** Exposes the greeting operation. */
import { defineService } from "relkit/services";

export const greeting = defineService({ functions: ["greeting.greet"] });
