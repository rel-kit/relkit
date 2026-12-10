import orders from "../../services/orders/service.js";
export default defineServiceRoutes(orders, {
  GET: "searchOrders",
  POST: {
    member: "createOrder",
    successStatus: 201,
  },
});
