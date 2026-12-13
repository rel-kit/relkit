/** The email client has what the selected entry's adapter declares, and every member otherwise
 * stays typed as a sentence that names the entry, the adapter and the capability. */
import { defineEmail, type EmailClientFor } from "relkit/emails";
import { z } from "zod";
import { receipt } from "./descriptors.js";
import "./registry.js";

const input = z.object({ customerName: z.string(), orderId: z.string() });
const plainReceipt = defineEmail({
  id: "orders.plain",
  input,
  subject: "Receipt",
  connection: "transactional",
});

declare const full: EmailClientFor<typeof receipt>;
declare const plain: EmailClientFor<typeof plainReceipt>;
const value = { customerName: "Ada", orderId: "ord_1" };

// The entry `email` declares schedule, cancel, status, idempotency and batch.
void full.send({
  to: "ada@example.com",
  input: value,
  scheduledAt: new Date(),
  idempotencyKey: "k",
});
void full.cancel("em_1");
void full.get("em_1");
void full.sendBatch([{ to: "ada@example.com", input: value }]);
// @ts-expect-error the batch of `full-mail` takes no attachments
void full.sendBatch([{ to: "a@example.com", input: value, attachments: [] }]);
// @ts-expect-error `full-mail` does not declare update
void full.update("em_1", { scheduledAt: new Date() });
// @ts-expect-error `full-mail` has no extras
void full.send({ to: "ada@example.com", input: value, provider: { topic: "x" } });

// The entry `transactional` declares nothing; its adapter has extras.
void plain.render(value);
void plain.send({
  to: "ada@example.com",
  input: value,
  provider: { configurationSet: "receipts" },
});
// @ts-expect-error `plain-mail` does not support cancel
void plain.cancel("em_1");
// @ts-expect-error `plain-mail` does not support get
void plain.get("em_1");
// @ts-expect-error `plain-mail` does not support sendBatch
void plain.sendBatch([]);
// @ts-expect-error `plain-mail` does not support scheduledAt
void plain.send({ to: "ada@example.com", input: value, scheduledAt: new Date() });
// @ts-expect-error `plain-mail` does not support idempotencyKey
void plain.send({ to: "ada@example.com", input: value, idempotencyKey: "k" });
// @ts-expect-error the input is typed by the descriptor
void plain.send({ to: "ada@example.com", input: { orderId: "ord_1" } });
