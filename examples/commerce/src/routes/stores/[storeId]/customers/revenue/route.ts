/** Maps GET to the store's revenue per customer, a query builder report. */
import { defineRoute } from "relkit/routes";
import sales from "../../../../../services/sales/service.js";

export const GET = defineRoute({ target: sales.customerRevenue, client: { operation: "query" } });
