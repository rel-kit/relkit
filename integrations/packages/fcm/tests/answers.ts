/** Error answers of the FCM API, in the form of its reference:
 * https://firebase.google.com/docs/reference/fcm/rest/v1/ErrorCode */
import type { StubAnswer } from "./fcm-stub.js";

export type Json =
  string | number | boolean | null | readonly Json[] | { readonly [name: string]: Json };

/** One documented error: the HTTP status, the canonical status and FCM's own code. */
export interface FcmFailure {
  readonly status: number;
  readonly canonical: string;
  readonly code?: string;
  readonly message?: string;
  /** Fields of the request that a `BadRequest` detail names. */
  readonly fields?: readonly string[];
  readonly retryAfter?: string;
}

/** Writes an error as FCM does. */
export function failure(options: FcmFailure): StubAnswer {
  const { status, canonical, code, message = "Refused by the stub", fields, retryAfter } = options;
  const details: Json[] = [];
  if (code !== undefined)
    details.push({
      "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError",
      errorCode: code,
    });
  if (fields !== undefined)
    details.push({
      "@type": "type.googleapis.com/google.rpc.BadRequest",
      fieldViolations: fields.map((field) => ({ field, description: message })),
    });
  return {
    status,
    body: { error: { code: status, message, status: canonical, details } },
    ...(retryAfter === undefined ? {} : { headers: { "retry-after": retryAfter } }),
  };
}

export const UNREGISTERED: FcmFailure = {
  status: 404,
  canonical: "NOT_FOUND",
  code: "UNREGISTERED",
};
export const INVALID_ARGUMENT: FcmFailure = {
  status: 400,
  canonical: "INVALID_ARGUMENT",
  code: "INVALID_ARGUMENT",
};
export const UNAUTHENTICATED: FcmFailure = { status: 401, canonical: "UNAUTHENTICATED" };
export const QUOTA_EXCEEDED: FcmFailure = {
  status: 429,
  canonical: "RESOURCE_EXHAUSTED",
  code: "QUOTA_EXCEEDED",
};
