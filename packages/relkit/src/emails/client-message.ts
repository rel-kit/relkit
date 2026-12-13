/**
 * Builds the finished `EmailMessage` an adapter receives: the capability checks for the optional
 * options, the sender order (the call, the descriptor, the adapter, `EMAIL_FROM`), the recipients
 * as lists and `scheduledAt` as a `Date`. The adapter never sees the template or the input.
 */
import type { EmailDescriptorAny } from "./define-email.types.js";
import type {
  EmailBinding,
  EmailRecipients,
  EmailSendOptionsAny,
  RenderedEmail,
} from "./client.types.js";
import { resolveEmailText } from "./client-render.js";
import type { EmailCapabilities, EmailMessage } from "./provider.types.js";
import { EmailOperationUnsupportedError, EmailSenderMissingError } from "./runtime-errors.js";

/**
 * The sender the local outbox stores when none resolves, beside the mark `sender not set`.
 * @experimental Emails are Labs and can change in any release.
 */
export const OUTBOX_PLACEHOLDER_SENDER = "Sender not set <sender-not-set@relkit.invalid>";

/** The capabilities the operations and options of the client need. */
export type EmailCapabilityName =
  "schedule" | "update" | "cancel" | "status" | "idempotency" | "batch";

/**
 * Whether a binding's adapter declares a capability.
 * @param binding - The email's binding.
 * @param capability - The capability.
 * @returns True when declared, and always for the local outbox with no entry.
 */
export function declares(binding: EmailBinding, capability: EmailCapabilityName): boolean {
  return (
    binding.capabilities === "all" ||
    (binding.capabilities as EmailCapabilities)[capability] !== undefined
  );
}

/**
 * Fails before any request when the adapter lacks what an operation or option needs.
 * @param binding - The email's binding.
 * @param capability - The capability that switches it on.
 * @param operation - The operation or option, as the error names it.
 * @throws EmailOperationUnsupportedError when the adapter does not declare the capability.
 */
export function requireCapability(
  binding: EmailBinding,
  capability: EmailCapabilityName,
  operation: string,
): void {
  if (!declares(binding, capability))
    throw new EmailOperationUnsupportedError(operation, binding.entry, binding.adapter);
}

/**
 * Checks the optional options of one send against the adapter.
 * @param binding - The email's binding.
 * @param options - The send's options.
 */
export function checkSendOptions(binding: EmailBinding, options: EmailSendOptionsAny): void {
  if (options.scheduledAt !== undefined) requireCapability(binding, "schedule", "scheduledAt");
  if (options.idempotencyKey !== undefined)
    requireCapability(binding, "idempotency", "idempotencyKey");
}

/**
 * Reads `scheduledAt` as a `Date`.
 * @param value - A `Date` or an ISO 8601 string.
 * @returns The time.
 * @throws TypeError for a value that is not a valid time.
 */
export function scheduledTime(value: Date | string): Date {
  const time = typeof value === "string" ? new Date(value) : value;
  if (!(time instanceof Date) || Number.isNaN(time.getTime()))
    throw new TypeError("scheduledAt must be a Date or an ISO 8601 string.");
  return time;
}

function list(value: EmailRecipients | undefined): readonly string[] {
  if (value === undefined) return Object.freeze([]);
  return Object.freeze(typeof value === "string" ? [value] : [...value]);
}

/** A message and whether its sender is the outbox's placeholder. */
export interface BuiltMessage {
  readonly message: EmailMessage<unknown>;
  readonly senderNotSet: boolean;
}

/**
 * Builds the message an adapter receives for one rendered email.
 * @param descriptor - The email.
 * @param binding - The email's binding.
 * @param options - The send's options.
 * @param value - The validated input, which `from` and `replyTo` functions read.
 * @param rendered - The subject and both body parts.
 * @returns The message, and whether no sender resolved.
 * @throws EmailSenderMissingError through an entry when no sender resolves.
 */
export function buildMessage(
  descriptor: EmailDescriptorAny,
  binding: EmailBinding,
  options: EmailSendOptionsAny,
  value: unknown,
  rendered: RenderedEmail,
): BuiltMessage {
  const from =
    options.from ??
    resolveEmailText(descriptor.from, value) ??
    binding.adapterFrom ??
    nonEmpty(binding.emailFrom);
  if (from === undefined && !binding.outbox)
    throw new EmailSenderMissingError(descriptor.id, binding.entry, binding.adapter);
  const replyTo = options.replyTo ?? resolveEmailText(descriptor.replyTo, value);
  const message: EmailMessage<unknown> = Object.freeze({
    from: from ?? OUTBOX_PLACEHOLDER_SENDER,
    to: list(options.to),
    cc: list(options.cc),
    bcc: list(options.bcc),
    ...(replyTo === undefined ? {} : { replyTo }),
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    headers: Object.freeze({ ...options.headers }),
    tags: Object.freeze({ ...options.tags }),
    attachments: Object.freeze([...(options.attachments ?? [])]),
    ...(options.idempotencyKey === undefined ? {} : { idempotencyKey: options.idempotencyKey }),
    ...(options.scheduledAt === undefined
      ? {}
      : { scheduledAt: scheduledTime(options.scheduledAt) }),
    ...(options.provider === undefined ? {} : { provider: options.provider }),
  });
  return { message, senderNotSet: from === undefined };
}

function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === "" ? undefined : value;
}
