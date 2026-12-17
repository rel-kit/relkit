/** The package's own development service; it has no export.ts. */
import { defineService } from "relkit/services";

export const ledger = defineService({ functions: ["ledger.record"] });
