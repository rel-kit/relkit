import { defineRoutes, http } from "relkit/routes";
export const routes = defineRoutes({
  GET: "orders.searchOrders",
  POST: {
    target: "orders.createOrder",
    successStatus: 201,
  },
});
