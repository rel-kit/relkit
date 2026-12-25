/** What the tests of the adapter share: one adapter over a stub, a message, and its receivers. */
import type {
  PushContext,
  PushMember,
  PushMessage,
  PushProvider,
} from "relkit/notifications/provider";
import type { FcmAudience, FcmFields } from "../src/index.js";
import { createFcmProvider, type FcmProviderOptions } from "../src/runtime/index.js";
import type { Json } from "./answers.js";
import { NOW, type FcmStub } from "./fcm-stub.js";

export type FcmProvider = PushProvider<FcmFields, FcmAudience>;
type JsonObject = { readonly [name: string]: Json };

export const TOKEN: PushMember = {
  kind: "device",
  address: { kind: "token", token: "token:1" },
  platform: "web",
};
export const FID: PushMember = {
  kind: "device",
  address: { kind: "fid", fid: "fid-1" },
  platform: "ios",
};

/** An adapter with the stub's account, at the time of the tests. */
export function adapter(
  stub: FcmStub,
  options: Partial<FcmProviderOptions> = {},
): Promise<FcmProvider> {
  return createFcmProvider({ ...stub.account, fetch: stub.fetch, now: () => NOW, ...options });
}

export function context(signal: AbortSignal = new AbortController().signal): PushContext {
  return { signal, entry: "default", idempotencyKey: "dlv_1" };
}

export function message(overrides: Partial<PushMessage<FcmFields>> = {}): PushMessage<FcmFields> {
  return {
    id: "dlv_1",
    title: "Parcel 27 left",
    data: {},
    notification: "orders.shipped",
    urgency: "active",
    ttlSeconds: 3_600,
    ...overrides,
  };
}

/** Sends one message and returns the request FCM got. */
export async function sent(
  stub: FcmStub,
  overrides: Partial<PushMessage<FcmFields>> = {},
  options: Partial<FcmProviderOptions> = {},
): Promise<{ readonly validate_only?: boolean; readonly message: JsonObject }> {
  const provider = await adapter(stub, options);
  await provider.send(message(overrides), TOKEN, context());
  return stub.requests.at(-1)?.body as never;
}
