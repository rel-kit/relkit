import { defineServiceRoutes, http } from "relkit/routes";
import orders from "../../services/orders/service.js";
export default defineServiceRoutes(orders, {
  GET: "searchOrders",
  POST: {
    member: "createOrder",
    successStatus: 201,
  },
});
