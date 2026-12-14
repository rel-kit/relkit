/**
 * The client of one email, `context.emails.<name>`. RelKit owns the common path for every adapter:
 * it validates the input, renders HTML and text, resolves the sender, checks what the selected
 * adapter declares, records the span and maps failures to the declared errors. The adapter, or the
 * local outbox standing in for it, receives finished messages only.
 */
import { getDescriptorIdentity } from "../invocation/index.js";
import type { EmailDescriptorAny } from "./define-email.types.js";
import type { EmailBinding, EmailClientAny, EmailSendOptionsAny } from "./client.types.js";
import { runEmailCall, type EmailCallScope } from "./client-call.js";
import {
  buildMessage,
  checkSendOptions,
  requireCapability,
  scheduledTime,
} from "./client-message.js";
import { renderEmail, renderValidated, validateEmailInput } from "./client-render.js";
import { checkBatch, batchResults } from "./client-batch.js";
import { statusResult } from "./client-status.js";
import type { EmailMessage } from "./provider.types.js";

/**
 * Creates the client of one email.
 * @param descriptor - The email's descriptor.
 * @param binding - The entry, adapter, provider and template the server binds to it.
 * @param scope - The invocation's bridge and signal, when the client serves a handler.
 * @returns A frozen client with `render`, `send` and, where the adapter declares them,
 * `sendBatch`, `get`, `update` and `cancel`.
 * @example const client = createEmailClient(orderReceipt, binding);
 * @experimental Emails are Labs and can change in any release.
 */
export function createEmailClient(
  descriptor: EmailDescriptorAny,
  binding: EmailBinding,
  scope: EmailCallScope = {},
): EmailClientAny {
  const email = getDescriptorIdentity(descriptor);
  const prepare = async (options: EmailSendOptionsAny): Promise<EmailMessage<unknown>> => {
    if (options === null || typeof options !== "object")
      throw new TypeError(`send of email ${email} takes an options object.`);
    checkSendOptions(binding, options);
    const value = await validateEmailInput(descriptor, options.input);
    const rendered = await renderValidated(descriptor, value, binding.loadTemplate);
    const built = buildMessage(descriptor, binding, options, value, rendered);
    if (built.senderNotSet)
      binding.notice?.(
        `Email ${email} was stored with no sender. Set EMAIL_FROM, or \`from\` on the descriptor, before sending through an entry.`,
      );
    return built.message;
  };
  const provider = binding.provider;
  return Object.freeze({
    render: (input: unknown) => renderEmail(descriptor, input, binding.loadTemplate),
    send: async (options: EmailSendOptionsAny) => {
      const message = await prepare(options);
      const result = await runEmailCall(binding, scope, {
        email,
        operation: "send",
        work: (context) => provider.send(message, context),
      });
      return Object.freeze({ id: result.id });
    },
    sendBatch: async (items: readonly EmailSendOptionsAny[]) => {
      requireCapability(binding, "batch", "sendBatch");
      checkBatch(email, binding, items);
      const messages: EmailMessage<unknown>[] = [];
      for (const item of items) messages.push(await prepare(item));
      const send = provider.sendBatch;
      if (send === undefined) throw unimplemented(binding, "sendBatch");
      const results = await runEmailCall(binding, scope, {
        email,
        operation: "sendBatch",
        work: (context) => send.call(provider, messages, context),
      });
      return batchResults(results, items.length);
    },
    get: async (id: string) => {
      requireCapability(binding, "status", "get");
      const get = provider.get;
      if (get === undefined) throw unimplemented(binding, "get");
      const status = await runEmailCall(binding, scope, {
        email,
        operation: "get",
        work: (context) => get.call(provider, id, context),
      });
      return statusResult(status);
    },
    update: async (id: string, change: { readonly scheduledAt: Date | string }) => {
      requireCapability(binding, "update", "update");
      const update = provider.update;
      if (update === undefined) throw unimplemented(binding, "update");
      const scheduledAt = scheduledTime(change?.scheduledAt as Date | string);
      const result = await runEmailCall(binding, scope, {
        email,
        operation: "update",
        work: (context) => update.call(provider, id, { scheduledAt }, context),
      });
      return Object.freeze({ id: result.id });
    },
    cancel: async (id: string) => {
      requireCapability(binding, "cancel", "cancel");
      const cancel = provider.cancel;
      if (cancel === undefined) throw unimplemented(binding, "cancel");
      const result = await runEmailCall(binding, scope, {
        email,
        operation: "cancel",
        work: (context) => cancel.call(provider, id, context),
      });
      return Object.freeze({ id: result.id });
    },
  });
}

/** An adapter that declares an operation and does not implement it. */
function unimplemented(binding: EmailBinding, operation: string): TypeError {
  return new TypeError(
    `The email adapter ${binding.adapter} declares ${operation} and does not implement it.`,
  );
}
