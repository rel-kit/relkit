/**
 * The two declared errors of emails. Every adapter's failures map to them, so a function lists
 * one under `errors` and returns it whichever provider sends. They carry no recipient, subject or
 * body.
 */
import { defineError } from "../functions/define-error.js";
import { s } from "../schema/index.js";

const reason = s.union([s.literal("provider"), s.literal("network"), s.literal("timeout")]);
const status = s.union([s.number(), s.null()]);

/** Why a provider call failed, as `emailSendFailed` and `emailOperationFailed` carry it.
 * @example const why: EmailFailureReason = "timeout";
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailFailureReason = "provider" | "network" | "timeout";

/**
 * A send or a batch failed: the provider answered with an error (`reason: "provider"` and its
 * `status`), no answer arrived (`network`) or none arrived in time (`timeout`). `retryable` is
 * true for `network`, `timeout`, a 429 and a 5xx. RelKit does not retry; after a timeout the
 * email may have gone out, so retry only with an `idempotencyKey`.
 * @example
 * try {
 *   await context.emails.orderReceipt.send({ to, input });
 * } catch (error) {
 *   if (error instanceof emailSendFailed) return error;
 *   throw error;
 * }
 * @experimental Emails are Labs and can change in any release.
 */
export const emailSendFailed = defineError({
  id: "emails.send-failed",
  data: s.object({
    /** The id of the email descriptor. */
    email: s.string(),
    /** The key of the `providers` entry, or `outbox` for the local outbox. */
    entry: s.string(),
    reason,
    /** The provider's HTTP status, or null when no answer arrived. */
    status,
    /** Whether a later try can succeed. */
    retryable: s.boolean(),
  }),
  message: (data) =>
    `Email ${data.email} was not sent through ${data.entry}: ${describe(data.reason, data.status)}.`,
  http: { status: 502 },
});

/**
 * `get`, `update` or `cancel` failed, such as cancelling an email that has already gone out. It
 * carries the operation, the entry's key, the reason, the provider's status and `retryable`, with
 * the same rules as `emailSendFailed`.
 * @example
 * try {
 *   await context.emails.trialEnding.cancel(id);
 * } catch (error) {
 *   if (error instanceof emailOperationFailed) return error;
 *   throw error;
 * }
 * @experimental Emails are Labs and can change in any release.
 */
export const emailOperationFailed = defineError({
  id: "emails.operation-failed",
  data: s.object({
    /** The id of the email descriptor. */
    email: s.string(),
    /** The operation that failed. */
    operation: s.union([s.literal("get"), s.literal("update"), s.literal("cancel")]),
    /** The key of the `providers` entry, or `outbox` for the local outbox. */
    entry: s.string(),
    reason,
    /** The provider's HTTP status, or null when no answer arrived. */
    status,
    /** Whether a later try can succeed. */
    retryable: s.boolean(),
  }),
  message: (data) =>
    `${data.operation} of email ${data.email} failed through ${data.entry}: ${describe(data.reason, data.status)}.`,
  http: { status: 502 },
});

function describe(reason: EmailFailureReason, status: number | null): string {
  if (reason === "timeout") return "the provider did not answer in time";
  if (reason === "network") return "the provider could not be reached";
  return status === null ? "the provider refused it" : `the provider answered ${status}`;
}
