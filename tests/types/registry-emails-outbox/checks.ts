/** With no email entry the local outbox serves every email, so the client has every operation. */
import type { ApplicationConnectionsOf } from "relkit/config";
import { defineApp, defineEnv } from "relkit/config";
import { defineEmail, type EmailClientFor } from "relkit/emails";
import type { EmailEntriesOf } from "relkit/emails/provider";
import { z } from "zod";

const app = defineApp({ env: defineEnv({}) });

declare global {
  namespace Relkit {
    interface ApplicationConnections extends ApplicationConnectionsOf<typeof app> {}
    interface EmailEntries extends EmailEntriesOf<typeof app> {}
  }
}

const receipt = defineEmail({
  id: "orders.receipt",
  input: z.object({ orderId: z.string() }),
  subject: "Receipt",
});
declare const client: EmailClientFor<typeof receipt>;
const input = { orderId: "ord_1" };
void client.send({
  to: "ada@example.com",
  input,
  scheduledAt: "2027-01-01T00:00:00Z",
  idempotencyKey: "k",
});
void client.sendBatch([{ to: "ada@example.com", input, attachments: [] }]);
void client.get("outbox_1");
void client.update("outbox_1", { scheduledAt: new Date() });
void client.cancel("outbox_1");
// @ts-expect-error the input is still typed by the descriptor
void client.render({ orderId: 1 });
