/**
 * The answer of a push adapter, made safe to act on and to store (Labs, design D8). An adapter is
 * code of others: it can answer what the contract does not allow, and its reason can quote the
 * receiver. An answer that cannot be read counts as `retry`.
 */
import type { PushResult } from "../provider.types.js";

/** The most of a provider's reason that is kept. */
const MAX_REASON = 500;

/**
 * As many characters in a row that a private value has too are taken for a quote of it, since a
 * provider may cut a text short. A shorter value is only looked for as a whole.
 */
const QUOTE = 12;

/** A value below this length, such as the user ID `4`, only counts as a word of its own, or it would
 * take digits out of a status code. */
const SHORT = 6;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * The answer of an adapter as the contract describes it.
 * @param answer - What the adapter returned.
 * @param privateValues - What the call holds of a user, which the reason may quote.
 * @returns A result with a bounded reason that holds none of them, and no longer part of one.
 */
export function pushAnswerOf(answer: PushResult, privateValues: readonly string[]): PushResult {
  const given: Partial<Record<string, unknown>> =
    answer !== null && typeof answer === "object" ? { ...answer } : {};
  const reason = reasonOf(given["reason"], privateValues);
  switch (given["status"]) {
    case "accepted":
      return typeof given["id"] === "string"
        ? { status: "accepted", id: given["id"] }
        : { status: "accepted" };
    case "gone":
      return { status: "gone", reason };
    case "refused":
      return {
        status: "refused",
        scope: given["scope"] === "connection" ? "connection" : "message",
        reason,
      };
    case "retry":
      return { status: "retry", reason, ...waitOf(given["retryAfterMs"]) };
    default:
      return { status: "retry", reason: "The adapter answered with no status RelKit knows." };
  }
}

/**
 * What a call that threw counts as. An adapter's error can hold the request with its address or its
 * key, so nothing of it is kept.
 * @returns A `retry`.
 */
export function threwAnswer(): PushResult {
  return { status: "retry", reason: "The adapter threw an error." };
}

function waitOf(value: unknown): { readonly retryAfterMs?: number } {
  return typeof value === "number" && value > 0 ? { retryAfterMs: value } : {};
}

function reasonOf(value: unknown, privateValues: readonly string[]): string {
  if (typeof value !== "string" || value === "") return "The provider gave no reason.";
  const quoted = new Set<number>();
  for (const secret of privateValues.flatMap(writtenForms)) {
    const length = Math.min(secret.length, QUOTE);
    for (let start = 0; start < MAX_REASON && length > 0; start += 1) {
      const part = value.slice(start, start + length);
      if (part.length < length || !secret.includes(part)) continue;
      if (length < SHORT && !isWord(value, start, start + length)) continue;
      for (let at = start; at < start + length; at += 1) quoted.add(at);
    }
  }
  const kept = Array.from({ length: Math.min(value.length, MAX_REASON) }, (_, at) => {
    if (!quoted.has(at)) return value[at];
    return quoted.has(at - 1) ? "" : "[removed]";
  });
  return kept.join("").slice(0, MAX_REASON);
}

function isWord(text: string, start: number, end: number): boolean {
  return !WORD_CHARACTER.test(text.charAt(start - 1)) && !WORD_CHARACTER.test(text.charAt(end));
}

/** A value as it is, as an address has it and as JSON has it. */
function writtenForms(value: string): readonly string[] {
  const escaped = JSON.stringify(value).slice(1, -1);
  // A text that was cut in half within a character cannot be in an address.
  if (/\p{Surrogate}/u.test(value)) return [value, escaped];
  return [value, encodeURIComponent(value), escaped];
}
