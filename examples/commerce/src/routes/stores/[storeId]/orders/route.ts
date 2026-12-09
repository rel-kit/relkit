/** Maps POST to placing an order in the store named by the path. */
import { defineRoute } from "relkit/routes";
import sales from "../../../../services/sales/service.js";

export const POST = defineRoute({ target: sales.placeOrder, client: { operation: "mutation" } });
