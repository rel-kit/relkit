import { defineTransform, http } from "relkit";
import { s } from "relkit/schema";
import { defineRoutes } from "relkit/routes";
import { orderOutput } from "../../../platform/schemas.js";

export const normalizeId = defineTransform({
  id: "orders.normalize-id",
  schema: s.string(),
});

export const routes = defineRoutes({
  GET: {
    id: "orders.get-route",
    target: "orders.get",
    request: http.input({
      orderId: http.transform(normalizeId, http.path("orderId")),
    }),
    responses: [http.success(200, orderOutput)],
  },
});
