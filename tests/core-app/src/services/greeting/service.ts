/** Exposes the greeting operation. */
import { defineService } from "relkit/services";
import greet from "./functions/greet.function.js";

export default defineService({ functions: { greet } });
