import { defineFunction } from "relkit";
import { receiptInput, receiptOutput } from "../../platform/schemas.js";

export const send = defineFunction({
  id: "send",
  input: receiptInput,
  output: receiptOutput,
  handler: async (input) => ({ receiptId: input.orderId }),
});
