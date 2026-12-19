/** The shop, which reads the import's payments. */
import { defineService } from "relkit/services";

export const shop = defineService({ functions: ["shop.register", "shop.report", "shop.tamper"] });
