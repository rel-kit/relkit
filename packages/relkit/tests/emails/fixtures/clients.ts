/** Shared fixtures of the email client tests: a descriptor, its template and bindings. */
import { defineEmail } from "../../../src/emails/define-email.ts";
import type { EmailBinding } from "../../../src/emails/client.types.ts";
import type {
  EmailCapabilities,
  EmailMessage,
  EmailProvider,
} from "../../../src/emails/provider.types.ts";
import { s } from "../../../src/schema/index.ts";

export const receipt = defineEmail({
  id: "orders.receipt",
  input: s.object({ orderId: s.string(), total: s.number() }),
  subject: ({ orderId }) => `Receipt ${orderId}`,
});

export const loadTemplate = () => import("./order-receipt.tsx");

export const input = { orderId: "ord_1", total: 42 } as const;

/** A provider that records each message and answers with sequential ids. */
export function recordingProvider(overrides: Partial<EmailProvider<unknown>> = {}) {
  const messages: EmailMessage<unknown>[] = [];
  const provider: EmailProvider<unknown> = {
    send: async (message) => {
      messages.push(message);
      return { id: `em_${messages.length}` };
    },
    ...overrides,
  };
  return { messages, provider };
}

/** A binding through the entry `email` of adapter `resend`. */
export function entryBinding(
  provider: EmailProvider<unknown>,
  capabilities: EmailCapabilities = {},
  extra: Partial<EmailBinding> = {},
): EmailBinding {
  return {
    entry: "email",
    adapter: "resend",
    capabilities,
    provider,
    outbox: false,
    loadTemplate,
    ...extra,
  };
}
