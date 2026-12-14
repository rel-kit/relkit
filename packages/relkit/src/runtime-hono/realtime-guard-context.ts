/**
 * Builds the second argument of a channel's `authorize` guard (design D9): the request, the session
 * lookup, and the clients the channel declares in `dependencies`. The clients come from the handle
 * `getRelkit()` reads and call as `system`, as for middleware. The realtime runtime calls this inside
 * the bounded authorization callback, on connect and before every frame, so a missing handle or a
 * failed client call denies access like any other failure of the guard.
 */
import { declaredClients } from "../engine/handle-clients.js";
import type { ChannelDescriptorAny } from "../realtime/internal.js";
import type { HttpAuthInvocation } from "./auth.js";

/** Session lookup for a request without an auth runtime: there is never a session. */
const NO_SESSION: HttpAuthInvocation = Object.freeze({ getSession: () => Promise.resolve(null) });

/** Inputs of one guard call. */
export interface GuardContextInput {
  /** Stored ID of the channel, for the clients' edges and spans. */
  readonly channelId: string;
  /** The channel, whose `dependencies` name the clients. */
  readonly descriptor: ChannelDescriptorAny;
  /** What the application's `trustedContext` returned, or undefined without one. */
  readonly trusted: {} | null | undefined;
  /** The request that opened the connection. */
  readonly request: Request;
  /** The request's session lookup, when the application has auth. */
  readonly auth: HttpAuthInvocation | undefined;
}

/**
 * The context the guard receives.
 * @param input - The channel, the trusted context, the request and its session lookup.
 * @returns A frozen `{ request, auth }` with the trusted context's fields and the declared clients;
 * a trusted context that is not an object is passed unchanged when nothing is declared, as before.
 * @throws ApplicationNotRunningError when clients are declared outside a running application.
 * @example const context = guardContext({ channelId, descriptor, trusted, request, auth });
 */
export function guardContext(input: GuardContextInput) {
  const { descriptor, trusted } = input;
  const declared = descriptor.dependencies;
  const record = typeof trusted === "object" && trusted !== null ? trusted : undefined;
  // An application's own non-object trusted context keeps reaching guards that declare nothing.
  if (declared === undefined && trusted !== undefined && record === undefined) return trusted;
  const fields = (record ?? {}) as {
    readonly request?: Request;
    readonly auth?: HttpAuthInvocation;
  };
  return Object.freeze({
    ...(declared === undefined ? {} : declaredClients(input.channelId, declared)),
    ...fields,
    request: fields.request ?? input.request,
    auth: fields.auth ?? input.auth ?? NO_SESSION,
  });
}
