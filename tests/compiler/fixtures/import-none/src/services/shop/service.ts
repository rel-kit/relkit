/** An application with an exported service package installed and not imported. */
import { defineService } from "relkit/services";

export const shop = defineService({ functions: ["shop.customerOf"] });
