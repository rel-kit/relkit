/**
 * What an answer of FCM means for RelKit. The codes are those of
 * https://firebase.google.com/docs/reference/fcm/rest/v1/ErrorCode
 */
import type { PushResult } from "relkit/notifications/provider";
import { isObject, retryAfterOf, type GoogleAnswer } from "./http.js";

/** What was asked of FCM. */
export type FcmOperation = "send" | "join" | "leave";

const FCM_ERROR = "type.googleapis.com/google.firebase.fcm.v1.FcmError";
const BAD_REQUEST = "type.googleapis.com/google.rpc.BadRequest";
/** https://firebase.google.com/docs/cloud-messaging/scale-fcm */
const QUOTA_WAIT_MS = 60_000;
const FAILURE_WAIT_MS = 10_000;

/** What to put right, for the codes that depend on the device as much as on the Firebase project. They
 * are tried again and never refuse the connection: a user can register a token of another project, and
 * that one device would hold up every push. */
const DEVICE_CODES: Readonly<Record<string, string>> = {
  SENDER_ID_MISMATCH: "the device is registered with another Firebase project",
  THIRD_PARTY_AUTH_ERROR: "check the APNs key and the web push certificate of the Firebase project",
  THIRD_PARTY_PERMISSION_DENIED:
    "check the APNs key and the web push certificate of the Firebase project",
};

/**
 * Turns an answer into an outcome. Only FCM's own code `UNREGISTERED` ends a device: a 404 without
 * it can also come from a wrong project.
 * @param answer - The answer, or undefined when none came.
 * @param operation - What was asked.
 * @param now - The time, in milliseconds.
 * @returns The outcome. Its reason has no text of Google's, which may repeat the request.
 */
export function outcomeOf(
  answer: GoogleAnswer | undefined,
  operation: FcmOperation,
  now: number,
): PushResult {
  if (answer === undefined) return { status: "retry", reason: "FCM gave no answer" };
  const { status } = answer;
  if (status >= 200 && status < 300) return acceptedOf(answer, operation);
  // The device already has the subscription.
  if (status === 409 && operation === "join") return { status: "accepted" };

  const code = fcmCodeOf(answer);
  const reason = reasonOf(answer, code);
  if (code === "UNREGISTERED") return { status: "gone", reason };
  if (code !== undefined && Object.hasOwn(DEVICE_CODES, code))
    return retry(`${reason}: ${DEVICE_CODES[code]}`, FAILURE_WAIT_MS);
  if (status === 429) return retry(reason, Math.max(QUOTA_WAIT_MS, retryAfterOf(answer, now)));
  if (status < 400 || status === 408 || status >= 500)
    return retry(reason, Math.max(FAILURE_WAIT_MS, retryAfterOf(answer, now)));
  if (code === undefined && (status === 401 || status === 403 || status === 404))
    return refusedAccess(answer, operation, reason);
  return refused("message", reason);
}

/**
 * Whether Google no longer takes the access token of a call.
 * @param answer - The answer. @returns True for a 401 that is not about a key inside the project.
 */
export function refusesToken(answer: GoogleAnswer): boolean {
  return answer.status === 401 && fcmCodeOf(answer) === undefined;
}

/**
 * A 401, a 403 or a 404 without FCM's code. Only Google's own word for a refused token or a missing
 * permission refuses the connection. A proxy can answer so to the text of one user, and a user can
 * register any installation ID, which is a 404.
 */
function refusedAccess(answer: GoogleAnswer, operation: FcmOperation, reason: string): PushResult {
  const canonical = errorOf(answer).status;
  if (answer.status === 401 && canonical === "UNAUTHENTICATED")
    return refused("connection", `${reason}: the access token was not accepted`);
  if (answer.status === 403 && canonical === "PERMISSION_DENIED")
    return refusedPermission(operation, reason);
  if (answer.status === 404 && canonical === "NOT_FOUND" && operation !== "send")
    return refused("message", reason);
  return retry(answer.status === 404 ? `${reason}: check the project ID` : reason, FAILURE_WAIT_MS);
}

/** A change never refuses the connection: an account that may only send keeps sending. */
function refusedPermission(operation: FcmOperation, reason: string): PushResult {
  return operation === "send"
    ? refused(
        "connection",
        `${reason}: the service account needs the permission cloudmessaging.messages.create`,
      )
    : refused(
        "message",
        `${reason}: groups need the role roles/firebasecloudmessaging.admin on the service account`,
      );
}

/** FCM answers a change with a JSON object, and a message with its name. Anything else is not FCM's. */
function acceptedOf({ status, body }: GoogleAnswer, operation: FcmOperation): PushResult {
  if (operation !== "send" && body !== undefined) return { status: "accepted" };
  return typeof body?.name === "string" && body.name !== ""
    ? { status: "accepted", id: body.name }
    : retry(`FCM answered ${status} without a result`, FAILURE_WAIT_MS);
}

function refused(scope: "message" | "connection", reason: string): PushResult {
  return { status: "refused", scope, reason };
}

function retry(reason: string, retryAfterMs: number): PushResult {
  return { status: "retry", reason, retryAfterMs };
}

function reasonOf(answer: GoogleAnswer, code: string | undefined): string {
  const word = code ?? codeWord(errorOf(answer).status);
  const fields = detailsOf(answer, BAD_REQUEST)
    .flatMap(({ fieldViolations }) => (Array.isArray(fieldViolations) ? fieldViolations : []))
    .map((violation: unknown) => (isObject(violation) ? violation.field : undefined))
    .filter((field) => typeof field === "string" && /^[a-zA-Z0-9_.[\]]{1,100}$/u.test(field));
  return [
    `FCM answered ${answer.status}`,
    ...(word === undefined ? [] : [word]),
    ...(fields.length === 0 ? [] : [`for ${fields.join(", ")}`]),
  ].join(" ");
}

/** FCM's own code, which says more than the status of the answer. */
function fcmCodeOf(answer: GoogleAnswer): string | undefined {
  return detailsOf(answer, FCM_ERROR)
    .map((detail) => codeWord(detail.errorCode))
    .find((code) => code !== undefined);
}

function codeWord(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Z_]{1,50}$/u.test(value) ? value : undefined;
}

function detailsOf(
  answer: GoogleAnswer,
  type: string,
): readonly Readonly<Record<string, unknown>>[] {
  const { details } = errorOf(answer);
  if (!Array.isArray(details)) return [];
  return details.filter(isObject).filter((detail) => detail["@type"] === type);
}

function errorOf({ body }: GoogleAnswer): Readonly<Record<string, unknown>> {
  return isObject(body?.error) ? body.error : {};
}
