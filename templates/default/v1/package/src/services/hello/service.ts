/** Declares the hello service, which export.ts exports for other RelKit applications. */
import { defineService } from "relkit/services";

export const hello = defineService({ functions: ["hello.greet"] });
