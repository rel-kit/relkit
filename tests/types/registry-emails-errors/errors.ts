/** Not run by `test:types`: `email-client-type-errors.test.ts` compiles it and reads the errors. */
import { defineEmail, type EmailClientFor } from "relkit/emails";
import { z } from "zod";
import "./registry.js";

const plainReceipt = defineEmail({
  id: "orders.plain",
  input: z.object({ orderId: z.string() }),
  subject: "Receipt",
  connection: "transactional",
});
declare const plain: EmailClientFor<typeof plainReceipt>;
void plain.cancel("em_1");
void plain.send({ to: "ada@example.com", input: { orderId: "ord_1" }, scheduledAt: new Date() });
