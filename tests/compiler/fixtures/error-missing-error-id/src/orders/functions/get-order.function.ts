import { defineError, defineFunction } from "relkit";
import { s } from "relkit/schema";
import notFound from "../errors/not-found.error.js";

const InvalidError = defineError({
  data: s.object({ orderId: s.string() }),
  message: "The order ID is invalid",
});

export default defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ orderId: s.string() }),
  errors: [notFound, InvalidError],
  handler: async ({ orderId }) => ({ orderId }),
});
