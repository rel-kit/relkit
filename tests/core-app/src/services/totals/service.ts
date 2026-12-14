/** Exposes the traced calculation. */
import { defineService } from "relkit/services";

export const totals = defineService({ functions: ["totals.total"] });
