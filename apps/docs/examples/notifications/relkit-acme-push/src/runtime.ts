/** The calls to Acme. The server loads this file; the application's configuration does not. */
// #region runtime
import type {
  PushContext,
  PushMember,
  PushMessage,
  PushProvider,
  PushResult,
  PushTarget,
} from "relkit/notifications/provider";
import type { RuntimeProviderContext, RuntimeProviderIntegration } from "relkit/provider";
import type { AcmeAudience, AcmeFields } from "./index.js";

export function createAcmePush(
  url: string,
  apiKey: string,
): PushProvider<AcmeFields, AcmeAudience> {
  const post = async (path: string, body: object, context: PushContext) =>
    resultOf(
      await fetch(new URL(path, url), {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "idempotency-key": context.idempotencyKey,
        },
        body: JSON.stringify(body),
        signal: context.signal,
      }),
    );
  return {
    send: (message, target, context) =>
      post("/messages", { ...requestOf(message), to: receiverOf(target) }, context),
    sync: async (change, context) => {
      if (change.kind === "forget") return unsupported;
      const { kind, group, member } = change;
      return post(`/groups/${group}/${kind}`, { to: receiverOf(member) }, context);
    },
  };
}

/** `provider` goes last, so that a field of the notification wins. */
function requestOf({ provider, ...message }: PushMessage<AcmeFields>) {
  const { title, body, url, imageUrl, data, urgency, collapseKey, ttlSeconds } = message;
  return {
    ...{ title, body, url, data, image: imageUrl },
    ...{ priority: urgency, collapse_key: collapseKey, ttl: ttlSeconds },
    ...provider,
  };
}

function receiverOf(target: PushMember | PushTarget<AcmeAudience>) {
  if (target.kind === "audience")
    return "group" in target.audience ? { group: target.audience.group } : target.audience.provider;
  if (target.kind === "device" && target.address.kind === "token")
    return { token: target.address.token };
  throw new TypeError("Acme takes a token or an audience.");
}

async function resultOf(response: Response): Promise<PushResult> {
  const { status, headers } = response;
  if (response.ok) {
    const { id } = (await response.json()) as { readonly id: string };
    return { status: "accepted", id };
  }
  const reason = `Acme answered ${status}.`;
  if (status === 410) return { status: "gone", reason };
  if (status === 401 || status === 403) return { status: "refused", scope: "connection", reason };
  if (status !== 429 && status < 500) return { status: "refused", scope: "message", reason };
  const seconds = Number(headers.get("retry-after"));
  return { status: "retry", reason, ...(seconds > 0 ? { retryAfterMs: seconds * 1_000 } : {}) };
}

const unsupported: PushResult = {
  status: "refused",
  scope: "message",
  reason: "Acme keeps no users.",
};

export const runtimeIntegration = {
  kind: "runtime-integration",
  integrationId: "acme-push",
  registrations: [
    {
      capability: "push",
      adapterId: "acme-push",
      protocolVersion: 1,
      create: ({ connection }: RuntimeProviderContext) => ({
        value: createAcmePush(String(connection["url"]), String(connection["apiKey"])),
      }),
    },
  ],
} satisfies RuntimeProviderIntegration<"acme-push">;
// #endregion runtime
