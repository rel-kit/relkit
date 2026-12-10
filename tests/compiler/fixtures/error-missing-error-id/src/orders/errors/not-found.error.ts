import { defineError } from "relkit";
import { s } from "relkit/schema";

const NotFoundError = defineError({
  data: s.object({ orderId: s.string() }),
  message: ({ orderId }) => `Order ${orderId} was not found`,
  http: { status: 404 },
});

export default NotFoundError;
