/** Maps GET to the store's sales by status, read from the `StoreSales` view. */
import { defineRoute } from "relkit/routes";
import sales from "../../../../services/sales/service.js";

export const GET = defineRoute({ target: sales.storeSales, client: { operation: "query" } });
