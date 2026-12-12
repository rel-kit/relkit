/** Email and PDF descriptors, the email provider capability and its adapter contract, with no
 * generated registry: names and ids are free strings here. */
import { defineApp, defineEnv } from "relkit/config";
import { defineEmail } from "relkit/emails";
import {
  defineEmailBehavior,
  EmailProviderError,
  type EmailExtras,
  type EmailProvider,
} from "relkit/emails/provider";
import { definePdf } from "relkit/pdfs";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { inngest } from "@relkit/inngest";
import { z } from "zod";

const receiptInput = z.object({ orderId: z.string(), totalCents: z.number() });

const receipt = defineEmail({
  id: "orders.receipt",
  input: receiptInput,
  subject: ({ orderId }) => `Your receipt for order ${orderId}`,
  from: "Acme <hello@acme.dev>",
  replyTo: ({ orderId }) => `orders+${orderId}@acme.dev`,
  examples: { paid: { orderId: "ord_1042", totalCents: 12_500 } },
  // No registry declares entries here, so any name is accepted.
  connection: "anything",
  template: "order-receipt",
});
const receiptId: "orders.receipt" = receipt.id;
void receiptId;

defineEmail({
  id: "orders.typo",
  input: receiptInput,
  subject: "Receipt",
  // @ts-expect-error an unknown option is an error on its key
  tempalte: "order-receipt",
});

defineEmail({
  id: "orders.subject",
  input: receiptInput,
  // @ts-expect-error the subject reads a field the input lacks
  subject: ({ orderNumber }) => `Order ${orderNumber}`,
});

defineEmail({
  id: "orders.example",
  input: receiptInput,
  subject: "Receipt",
  // @ts-expect-error an example omits a required field of the input
  examples: { paid: { orderId: "ord_1" } },
});

const invoice = definePdf({
  id: "orders.invoice",
  input: z.object({ orderId: z.string(), theme: z.enum(["light", "dark"]).default("light") }),
  size: "a4",
  filename: ({ orderId, theme }) => `invoice-${orderId}-${theme}.pdf`,
  examples: { first: { orderId: "ord_1042" } },
});
const invoiceSize: "a4" | "letter" | string = invoice.size;
void invoiceSize;

definePdf({ id: "orders.letter", input: receiptInput, size: "letter", filename: "letter.pdf" });

definePdf({
  id: "orders.pdf-example",
  input: receiptInput,
  size: "a4",
  filename: "receipt.pdf",
  // @ts-expect-error an example omits a required field of the input
  examples: { paid: { orderId: "ord_1" } },
});

definePdf({
  id: "orders.connection",
  input: receiptInput,
  size: "a4",
  filename: "invoice.pdf",
  // @ts-expect-error a PDF has no provider, so `connection` is an error on its key
  connection: "default",
});

definePdf({
  id: "orders.filename",
  input: receiptInput,
  size: "a4",
  // @ts-expect-error the file name reads a field the input lacks
  filename: ({ invoiceNumber }) => `${invoiceNumber}.pdf`,
});

definePdf({
  id: "orders.size",
  input: receiptInput,
  // @ts-expect-error a page size that is not one of the named sizes
  size: "a9",
  filename: "invoice.pdf",
});

// An email adapter: capability `email`, its capabilities as literal data, a type-only mark for
// its own `send` options.
function mailer() {
  const adapter = defineProviderAdapter({
    integration: defineIntegrationReference("test-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "test-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({
      cancel: true,
      batch: { max: 100, attachments: false, schedule: false },
    }),
  });
  return adapter as typeof adapter & EmailExtras<{ stream?: string }>;
}

defineApp({ env: defineEnv({}), providers: { default: inngest(), email: mailer() } });

defineApp({
  env: defineEnv({}),
  // @ts-expect-error email services are entries of providers, not a key of defineApp
  email: mailer(),
});

// An adapter whose runtime implements only `send` satisfies the contract.
const sendOnly: EmailProvider = {
  send: async (message, context) => {
    if (context.signal.aborted) throw new EmailProviderError("aborted", { status: 499 });
    return { id: `${context.entry}:${message.to.join(",")}` };
  },
};
void sendOnly;

// @ts-expect-error `send` is required
const noSend: EmailProvider = { cancel: async (id: string) => ({ id }) };
void noSend;

// @ts-expect-error a capability that is not one of the six
defineEmailBehavior({ tracking: true });
