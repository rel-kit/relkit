/**
 * The rules of `sendBatch` that hold before any request: the list fits the adapter's `max`, and no
 * item carries attachments or `scheduledAt` that the adapter's batch does not take. The local
 * outbox with no entry takes any batch.
 */
import type { EmailBinding, EmailSendOptionsAny } from "./client.types.js";
import type { EmailBatchResult, EmailCapabilities } from "./provider.types.js";
import { EmailBatchRefusedError } from "./runtime-errors.js";

/**
 * Refuses a batch the adapter would refuse.
 * @param email - The email's id.
 * @param binding - The email's binding.
 * @param items - The batch.
 * @throws EmailBatchRefusedError naming the limit or the option.
 */
export function checkBatch(
  email: string,
  binding: EmailBinding,
  items: readonly EmailSendOptionsAny[],
): void {
  if (!Array.isArray(items)) throw new TypeError(`sendBatch of email ${email} takes a list.`);
  if (binding.capabilities === "all") return;
  const batch = (binding.capabilities as EmailCapabilities).batch;
  if (batch === undefined) return;
  const refuse = (why: string) =>
    new EmailBatchRefusedError(email, binding.entry, binding.adapter, why);
  if (items.length > batch.max)
    throw refuse(`it has ${items.length} items and the limit is ${batch.max}`);
  items.forEach((item, index) => {
    if (!batch.attachments && (item.attachments?.length ?? 0) > 0)
      throw refuse(`item ${index} carries attachments, which its batch does not take`);
    if (!batch.schedule && item.scheduledAt !== undefined)
      throw refuse(`item ${index} carries scheduledAt, which its batch does not take`);
  });
}

/**
 * Checks the adapter's answer: one result per item, in order.
 * @param results - What the adapter returned.
 * @param count - The number of items sent.
 * @returns Frozen results.
 * @throws TypeError when the adapter returned a different number of results.
 */
export function batchResults(
  results: readonly EmailBatchResult[],
  count: number,
): readonly EmailBatchResult[] {
  if (!Array.isArray(results) || results.length !== count)
    throw new TypeError(
      `The email adapter returned ${Array.isArray(results) ? results.length : "no"} batch results for ${count} items.`,
    );
  return Object.freeze(results.map((result) => Object.freeze({ ...result })));
}
