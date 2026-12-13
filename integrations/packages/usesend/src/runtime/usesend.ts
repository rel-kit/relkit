/** The useSend email provider over its REST API, hosted or self-hosted. */
import type { EmailDeliveryState, EmailMessage, EmailProvider } from "relkit/emails/provider";
import { base64, callJson, field, type JsonClient } from "./http.js";

/**
 * Settings of the useSend provider.
 * @experimental Emails are Labs and can change in any release.
 */
export interface UsesendProviderOptions {
  readonly apiKey: string;
  /** The instance; `https://app.usesend.com` when left out. */
  readonly url?: string;
  readonly fetch?: typeof globalThis.fetch;
}

const STATES: Readonly<Record<string, EmailDeliveryState>> = {
  SCHEDULED: "scheduled",
  QUEUED: "queued",
  DELIVERY_DELAYED: "queued",
  SENT: "sent",
  DELIVERED: "delivered",
  OPENED: "delivered",
  CLICKED: "delivered",
  BOUNCED: "bounced",
  COMPLAINED: "complained",
  CANCELLED: "canceled",
  FAILED: "failed",
  REJECTED: "failed",
  RENDERING_FAILURE: "failed",
  SUPPRESSED: "failed",
};

/**
 * Creates the useSend provider.
 * @param options - The API key, the instance URL, and the fetch a test replaces.
 * @returns The provider.
 * @example const provider = createUsesendProvider({ apiKey: "us_123" });
 * @experimental Emails are Labs and can change in any release.
 */
export function createUsesendProvider(options: UsesendProviderOptions): EmailProvider<never> {
  if (typeof options.apiKey !== "string" || options.apiKey.trim() === "")
    throw new TypeError("useSend apiKey is empty");
  const client: JsonClient = {
    baseUrl: `${withoutTrailingSlashes(options.url ?? "https://app.usesend.com")}/api/v1`,
    headers: { authorization: `Bearer ${options.apiKey}` },
    fetch: options.fetch ?? globalThis.fetch,
  };
  const path = (id: string) => `/emails/${encodeURIComponent(id)}`;
  return {
    send: async (message, context) => {
      const headers =
        message.idempotencyKey === undefined
          ? {}
          : { headers: { "idempotency-key": message.idempotencyKey } };
      const answer = await callJson(
        client,
        { method: "POST", path: "/emails", body: body(message), ...headers },
        context,
      );
      return { id: field(answer, "emailId") };
    },
    sendBatch: async (messages, context) => {
      const answer = await callJson(
        client,
        { method: "POST", path: "/emails/batch", body: messages.map(body) },
        context,
      );
      const data = (Array.isArray(answer.data) ? answer.data : []) as Record<string, unknown>[];
      return messages.map((_, index) => ({ id: field(data[index] ?? {}, "emailId") }));
    },
    get: async (id, context) => {
      const answer = await callJson(client, { method: "GET", path: path(id) }, context);
      const events = (Array.isArray(answer.emailEvents) ? answer.emailEvents : []) as {
        status?: unknown;
        createdAt?: unknown;
      }[];
      const latest = [...events].sort((left, right) =>
        String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? "")),
      )[0];
      const event = typeof latest?.status === "string" ? latest.status : "";
      const at = typeof answer.scheduledAt === "string" ? new Date(answer.scheduledAt) : undefined;
      return {
        id,
        status: STATES[event] ?? "unknown",
        providerStatus: event === "" ? "none" : event,
        ...(at === undefined || Number.isNaN(at.getTime()) ? {} : { scheduledAt: at }),
      };
    },
    update: async (id, change, context) => {
      await callJson(
        client,
        {
          method: "PATCH",
          path: path(id),
          body: { scheduledAt: change.scheduledAt.toISOString() },
        },
        context,
      );
      return { id };
    },
    cancel: async (id, context) => {
      await callJson(client, { method: "POST", path: `${path(id)}/cancel` }, context);
      return { id };
    },
  };
}

/** Maps a rendered message to useSend's body fields; useSend has no field for `tags`. */
function body(message: EmailMessage<never>): Record<string, unknown> {
  return {
    from: message.from,
    to: message.to,
    ...(message.cc.length === 0 ? {} : { cc: message.cc }),
    ...(message.bcc.length === 0 ? {} : { bcc: message.bcc }),
    ...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
    subject: message.subject,
    html: message.html,
    text: message.text,
    ...(Object.keys(message.headers).length === 0 ? {} : { headers: message.headers }),
    ...(message.attachments.length === 0
      ? {}
      : {
          attachments: message.attachments.map((file) => ({
            filename: file.filename,
            content: base64(file.bytes),
          })),
        }),
    ...(message.scheduledAt === undefined
      ? {}
      : { scheduledAt: message.scheduledAt.toISOString() }),
  };
}

/** Drops trailing slashes with a loop: a regular expression here is slow on many slashes. */
function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
}
