/** The checks of the email suite, each over one fresh provider. */
import { EmailProviderError, type EmailOperationContext } from "relkit/emails/provider";
import type {
  ConformanceMessage,
  DeliveredEmail,
  EmailsConformanceOptions,
} from "./emails-conformance.types.js";

/** Fails the case with `message` unless `condition` holds. */
export function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** A live context for the entry `email`. */
export function context(signal: AbortSignal = new AbortController().signal): EmailOperationContext {
  return { signal, entry: "email" };
}

/** A message with every field of `send` set. */
export function message(overrides: Partial<ConformanceMessage> = {}): ConformanceMessage {
  return {
    from: "Shop <shop@example.com>",
    to: ["ada@example.com", "alan@example.com"],
    cc: ["cc@example.com"],
    bcc: ["bcc@example.com"],
    replyTo: "support@example.com",
    subject: "Receipt ord_1",
    html: "<p>Thanks, Ada</p>",
    text: "Thanks, Ada",
    headers: { "X-Order": "ord_1" },
    tags: { kind: "receipt" },
    attachments: [],
    ...overrides,
  };
}

/** Reads what the provider received under `id`, failing the case when it received nothing. */
export async function received(
  options: EmailsConformanceOptions,
  id: string,
): Promise<DeliveredEmail> {
  check(typeof id === "string" && id.length > 0, "send returns a non-empty id");
  const email = await options.delivered(id);
  check(email !== undefined, `the provider received the email ${id}`);
  return email;
}

/** Tells whether two lists hold the same strings in the same order. */
export function same(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/** Checks that every field of `sent` arrived as given. */
export function compare(
  options: EmailsConformanceOptions,
  sent: ConformanceMessage,
  got: DeliveredEmail,
): void {
  check(got.from === sent.from, `from arrives as ${sent.from}, got ${got.from}`);
  for (const field of ["to", "cc", "bcc"] as const)
    check(same(got[field], sent[field]), `${field} arrives in order`);
  check(got.replyTo === sent.replyTo, "replyTo arrives");
  check(got.subject === sent.subject, "subject arrives");
  check(got.html === sent.html, "the HTML part arrives");
  check(got.text === sent.text, "the text part arrives");
  for (const [name, value] of Object.entries(sent.headers))
    check(got.headers[name] === value, `the header ${name} arrives`);
  if (options.drops?.includes("tags") === true) return;
  for (const [name, value] of Object.entries(sent.tags))
    check(got.tags?.[name] === value, `the tag ${name} arrives`);
}

/** Expects `work` to reject, and returns the rejection. */
export async function rejection(work: () => Promise<unknown>, what: string): Promise<unknown> {
  try {
    await work();
  } catch (error) {
    return error;
  }
  throw new Error(`${what} rejects`);
}

/** Checks that a provider answer with `status` rejects with `EmailProviderError` and that status. */
export async function providerFailure(
  options: EmailsConformanceOptions,
  status: number,
): Promise<void> {
  options.fail({ status });
  const error = await rejection(() => options.create().send(message(), context()), `a ${status}`);
  check(error instanceof EmailProviderError, `a ${status} rejects with EmailProviderError`);
  check(error.status === status, `EmailProviderError carries the status ${status}`);
}

/** Bytes that are not valid UTF-8, so a text encoding of the attachment shows. */
export const BINARY = new Uint8Array([0, 255, 254, 1, 128, 10, 13, 37, 80, 68, 70]);
