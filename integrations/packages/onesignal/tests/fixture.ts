/** What the tests of the adapter share: one adapter over a stub, a message, and its receiver. */
import type {
  PushContext,
  PushMember,
  PushMessage,
  PushProvider,
  PushResult,
} from "relkit/notifications/provider";
import type { OneSignalAudience, OneSignalFields } from "../src/index.js";
import { createOneSignalProvider, type OneSignalProviderOptions } from "../src/runtime/index.js";
import type { Json } from "./identity-keys.js";
import { NOW, type OneSignalStub, type StubAnswer } from "./onesignal-stub.js";

export type OneSignalProvider = PushProvider<OneSignalFields, OneSignalAudience>;
export type Request = { readonly [name: string]: Json };

export const USER: PushMember = { kind: "user", userId: "user/1" };

/** An adapter with the stub's app and no identity key, at the time of the tests. */
export function adapter(
  { account, fetch }: OneSignalStub,
  options: Partial<OneSignalProviderOptions> = {},
): Promise<OneSignalProvider> {
  const { appId, apiKey } = account;
  return createOneSignalProvider({
    appId,
    apiKey,
    fetch,
    now: () => NOW,
    pause: async (_milliseconds, signal) => signal.throwIfAborted(),
    ...options,
  });
}

export function context(signal: AbortSignal = new AbortController().signal): PushContext {
  return { signal, entry: "default", idempotencyKey: "0198c0de-0000-7000-8000-000000000001" };
}

export function message(
  overrides: Partial<PushMessage<OneSignalFields>> = {},
): PushMessage<OneSignalFields> {
  return {
    id: "0198c0de-0000-7000-8000-000000000001",
    title: "Parcel 27 left",
    data: {},
    notification: "orders.shipped",
    urgency: "active",
    ttlSeconds: 3_600,
    ...overrides,
  };
}

/** Sends one message and returns the request OneSignal got. */
export async function sent(
  stub: OneSignalStub,
  overrides: Partial<PushMessage<OneSignalFields>> = {},
): Promise<Request> {
  const provider = await adapter(stub);
  await provider.send(message(overrides), USER, context());
  return stub.calls.at(-1)?.body as Request;
}

/** What a send becomes when OneSignal answers it this way. */
export async function outcome(stub: OneSignalStub, answer: StubAnswer): Promise<PushResult> {
  stub.answer(() => answer);
  const provider = await adapter(stub);
  return provider.send(message(), USER, context());
}
