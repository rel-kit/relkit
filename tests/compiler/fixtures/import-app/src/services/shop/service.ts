/** The application's own service, which calls the import. */
import { defineService } from "relkit/services";

export const shop = defineService({ functions: ["shop.checkout", "shop.customerOf"] });
