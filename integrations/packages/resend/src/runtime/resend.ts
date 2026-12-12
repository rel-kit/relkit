/** The Resend email provider: `send`, `sendBatch`, `get`, `update` and `cancel` over its REST API. */
import type {
  EmailDeliveryState,
  EmailMessage,
  EmailOperationContext,
  EmailProvider,
} from "relkit/emails/provider";
import { base64, callJson, field, type JsonClient } from "./http.js";

/**
 * Settings of the Resend provider.
 * @experimental Emails are Labs and can change in any release.
 */
export interface ResendProviderOptions {
  readonly apiKey: string;
  /** Resend's API; a test points it at a local stub. */
  readonly baseUrl?: string;
  readonly fetch?: typeof globalThis.fetch;
}

const STATES: Readonly<Record<string, EmailDeliveryState>> = {
  scheduled: "scheduled",
  queued: "queued",
  delivery_delayed: "queued",
  sent: "sent",
  delivered: "delivered",
  opened: "delivered",
  clicked: "delivered",
  bounced: "bounced",
  complained: "complained",
  canceled: "canceled",
  failed: "failed",
  suppressed: "failed",
};

/**
 * Creates the Resend provider.
 * @param options - The API key, and the base URL and fetch a test replaces.
 * @returns The provider.
 * @example const provider = createResendProvider({ apiKey: "re_123" });
 * @experimental Emails are Labs and can change in any release.
 */
export function createResendProvider(options: ResendProviderOptions): EmailProvider<never> {
  if (typeof options.apiKey !== "string" || options.apiKey.trim() === "")
    throw new TypeError("Resend apiKey is empty");
  const client: JsonClient = {
    baseUrl: withoutTrailingSlashes(options.baseUrl ?? "https://api.resend.com"),
    headers: { authorization: `Bearer ${options.apiKey}`, "user-agent": "relkit-resend" },
    fetch: options.fetch ?? globalThis.fetch,
  };
  const path = (id: string) => `/emails/${encodeURIComponent(id)}`;
  return {
    send: async (message, context) => {
      const answer = await callJson(
        client,
        {
          method: "POST",
          path: "/emails",
          body: body(message),
          ...(message.idempotencyKey === undefined
            ? {}
            : { headers: { "idempotency-key": message.idempotencyKey } }),
        },
        context,
      );
      return { id: field(answer, "id") };
    },
    sendBatch: async (messages, context) => {
      const answer = await callJson(
        client,
        { method: "POST", path: "/emails/batch", body: messages.map(body) },
        context,
      );
      const data = Array.isArray(answer.data) ? (answer.data as Record<string, unknown>[]) : [];
      return messages.map((_, index) => ({ id: field(data[index] ?? {}, "id") }));
    },
    get: async (id, context) => {
      const answer = await callJson(client, { method: "GET", path: path(id) }, context);
      const event = typeof answer.last_event === "string" ? answer.last_event : "";
      const at =
        typeof answer.scheduled_at === "string" ? new Date(answer.scheduled_at) : undefined;
      return {
        id,
        status: STATES[event] ?? "unknown",
        providerStatus: event === "" ? "null" : event,
        ...(at === undefined || Number.isNaN(at.getTime()) ? {} : { scheduledAt: at }),
      };
    },
    update: async (id, change, context: EmailOperationContext) => {
      await callJson(
        client,
        {
          method: "PATCH",
          path: path(id),
          body: { scheduled_at: change.scheduledAt.toISOString() },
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

/** Maps a rendered message to Resend's body fields. */
function body(message: EmailMessage<never>): Record<string, unknown> {
  const tags = Object.entries(message.tags).map(([name, value]) => ({ name, value }));
  return {
    from: message.from,
    to: message.to,
    ...(message.cc.length === 0 ? {} : { cc: message.cc }),
    ...(message.bcc.length === 0 ? {} : { bcc: message.bcc }),
    ...(message.replyTo === undefined ? {} : { reply_to: message.replyTo }),
    subject: message.subject,
    html: message.html,
    text: message.text,
    ...(Object.keys(message.headers).length === 0 ? {} : { headers: message.headers }),
    ...(tags.length === 0 ? {} : { tags }),
    ...(message.attachments.length === 0
      ? {}
      : {
          attachments: message.attachments.map((file) => ({
            filename: file.filename,
            content: base64(file.bytes),
            content_type: file.contentType,
          })),
        }),
    ...(message.scheduledAt === undefined
      ? {}
      : { scheduled_at: message.scheduledAt.toISOString() }),
  };
}

/** Drops trailing slashes with a loop: a regular expression here is slow on many slashes. */
function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
}
