/** Exposes the traced calculation. */
import { defineService } from "relkit/services";
import total from "./functions/total.function.js";

export default defineService({ functions: { total } });
