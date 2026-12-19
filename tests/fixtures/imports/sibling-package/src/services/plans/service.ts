/** A second exported service of the package, which calls its sibling moyasar. */
import { defineService } from "relkit/services";

export const plans = defineService({ functions: ["plans.subscribe"] });
