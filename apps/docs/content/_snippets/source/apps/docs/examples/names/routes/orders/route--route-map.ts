import { defineRoutes, http } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  POST: {
    target: "orders.createOrder",
    successStatus: 201,
  },
});
