/**
 * What an answer of OneSignal means for RelKit. OneSignal documents the answers with each call and
 * their meaning at https://documentation.onesignal.com/reference/rate-limits, and has no list of codes.
 */
import type { PushResult } from "relkit/notifications/provider";
import { isObject, retryAfterOf, type OneSignalAnswer } from "./http.js";

/** What was asked of OneSignal. */
export type OneSignalOperation = "send" | "cancel" | "join" | "leave" | "forget";

/** An answer that names no time to wait gets at least this long. */
const FAILURE_WAIT_MS = 10_000;
/** A code such as `auth-1`; any other text can repeat the request. */
const CODE = /^[a-z]{1,20}-\d{1,3}$/u;

/** What a plan lacks: "This API is not available for applications on your plan." */
const ABOUT_PLAN = /\bplans?\b/iu;
/** What says that a 403 is about the key. A page of a proxy, or a refusal of one message, does not. */
const ABOUT_KEY = /\b(?:authorization header|api key|access denied)\b/iu;

/**
 * Turns an answer into an outcome.
 * @param answer - The answer, or undefined when none came.
 * @param operation - What was asked.
 * @param now - The time, in milliseconds.
 * @param fields - The fields of the request, which a reason may name.
 * @returns The outcome. Its reason has no text of OneSignal's, which may repeat the request.
 */
export function outcomeOf(
  answer: OneSignalAnswer | undefined,
  operation: OneSignalOperation,
  now: number,
  fields: readonly string[] = [],
): PushResult {
  if (answer === undefined) return { status: "retry", reason: "OneSignal gave no answer" };
  const { status } = answer;
  if (status >= 200 && status < 300)
    return operation === "send" ? sentOf(answer) : { status: "accepted" };

  const reason = reasonOf(answer, fields);
  const isBusy = status < 400 || status === 408 || status === 429 || status >= 500;
  if (isBusy) return retry(reason, Math.max(FAILURE_WAIT_MS, retryAfterOf(answer, now)));
  if (status === 401 || status === 403) return refusedKey(answer, operation, reason);
  if (operation === "send") return refusedSend(status, reason);
  if (operation === "cancel") return refusedCancel(status, reason);
  return refusedChange(status, operation, reason);
}

/**
 * An answer to a message. An empty `id` says that nobody of the receiver is subscribed. Text that is
 * no JSON says nothing, and the call can be made again, for OneSignal drops a repeated
 * `idempotency_key`: https://documentation.onesignal.com/reference/push-notification
 */
function sentOf({ status, body }: OneSignalAnswer): PushResult {
  if (body === undefined)
    return retry(`OneSignal answered ${status} without a JSON object`, FAILURE_WAIT_MS);
  return typeof body.id === "string" && body.id !== ""
    ? { status: "accepted", id: body.id }
    : { status: "gone", reason: "OneSignal has no subscribed device for this receiver" };
}

/**
 * A 401 or a 403. Only a message or its cancel, which carry the app key alone, can refuse the
 * connection, and only by an answer about that key. On the user endpoints it can be the identity
 * key, without which pushes still leave.
 */
function refusedKey(
  answer: OneSignalAnswer,
  operation: OneSignalOperation,
  reason: string,
): PushResult {
  const texts = textsOf(answer);
  if (texts.some((text) => ABOUT_PLAN.test(text)))
    return refused("message", `${reason}: the plan of the app does not have this`);
  if (operation !== "send" && operation !== "cancel")
    return retry(`${reason}: check the app key and the identity key`, FAILURE_WAIT_MS);
  const isAboutKey =
    answer.status === 401 ||
    Array.isArray(answer.body?.reference) ||
    texts.some((text) => ABOUT_KEY.test(text));
  return isAboutKey
    ? refused("connection", `${reason}: check the app ID and the app key, and its allowed IPs`)
    : retry(reason, FAILURE_WAIT_MS);
}

function refusedSend(status: number, reason: string): PushResult {
  return status === 409 ? retry(reason, FAILURE_WAIT_MS) : refused("message", reason);
}

/** A message that has left, or that OneSignal does not hold, cannot be stopped, and that is no fault:
 * https://documentation.onesignal.com/reference/cancel-message */
function refusedCancel(status: number, reason: string): PushResult {
  if (status === 400 || status === 404)
    return { status: "gone", reason: `${reason}: it no longer holds the message` };
  return status === 409 ? retry(reason, FAILURE_WAIT_MS) : refused("message", reason);
}

function refusedChange(
  status: number,
  operation: "join" | "leave" | "forget",
  reason: string,
): PushResult {
  // A user OneSignal does not know has no tag and nothing to delete.
  if (status === 404 && operation !== "join") return { status: "accepted" };
  if (operation === "forget" && status === 409) return retry(reason, FAILURE_WAIT_MS);
  return refused(
    "message",
    operation === "join"
      ? `${reason}: the plan of the app caps the tags of a user, and a user ID has up to 128 characters`
      : reason,
  );
}

function refused(scope: "message" | "connection", reason: string): PushResult {
  return { status: "refused", scope, reason };
}

function retry(reason: string, retryAfterMs: number): PushResult {
  return { status: "retry", reason, retryAfterMs };
}

function reasonOf(answer: OneSignalAnswer, fields: readonly string[]): string {
  const texts = textsOf(answer);
  const code = texts.find((text) => CODE.test(text));
  const words = new Set(texts.flatMap((text) => text.split(/[^A-Za-z0-9_]+/u)));
  const named = fields.filter((field) => words.has(field));
  return [
    `OneSignal answered ${answer.status}`,
    ...(code === undefined ? [] : [code]),
    ...(named.length === 0 ? [] : [`about ${named.join(", ")}`]),
  ].join(" ");
}

/** The texts of an error: OneSignal lists them alone, or as objects with a `code` and a `title`. */
function textsOf({ body }: OneSignalAnswer): readonly string[] {
  const errors = Array.isArray(body?.errors) ? (body.errors as readonly unknown[]) : [];
  return errors
    .flatMap((error) => (isObject(error) ? [error.code, error.title] : [error]))
    .filter((text) => typeof text === "string");
}
