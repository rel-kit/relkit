/** A stub of Resend's API: it stores each email it accepts and answers as Resend's pages state. */
import type { DeliveredEmail } from "@relkit/testing/emails-conformance";
import { startStub, type Stub, type StubRequest } from "./stub.ts";

interface Stored {
  readonly body: Record<string, unknown>;
  readonly key: string | null;
  event: string;
  scheduledAt: string | undefined;
}

/** The stub and a decoder of what it received. */
export interface ResendStub extends Stub {
  delivered(id: string): DeliveredEmail | undefined;
}

/** Starts the stub. */
export function startResendStub(): ResendStub {
  const emails = new Map<string, Stored>();
  const accept = (body: Record<string, unknown>, key: string | null) => {
    const id = `re_${emails.size + 1}`;
    const scheduledAt = body.scheduled_at as string | undefined;
    emails.set(id, {
      body,
      key,
      event: scheduledAt === undefined ? "sent" : "scheduled",
      scheduledAt,
    });
    return id;
  };
  const stub = startStub((request: StubRequest) => {
    const [, , id, action] = request.path.split("/");
    if (request.method === "POST" && request.path === "/emails")
      return Response.json({
        id: accept(request.body as Record<string, unknown>, request.headers.get("idempotency-key")),
      });
    if (request.method === "POST" && request.path === "/emails/batch")
      return Response.json({
        data: (request.body as Record<string, unknown>[]).map((item) => ({
          id: accept(item, null),
        })),
      });
    const stored = id === undefined ? undefined : emails.get(id);
    if (stored === undefined)
      return Response.json({ name: "not_found", message: "Email not found" }, { status: 404 });
    if (request.method === "GET")
      return Response.json({
        id,
        last_event: stored.event,
        scheduled_at: stored.scheduledAt ?? null,
      });
    if (request.method === "PATCH") {
      stored.scheduledAt = (request.body as { scheduled_at: string }).scheduled_at;
      return Response.json({ object: "email", id });
    }
    if (request.method === "POST" && action === "cancel") {
      stored.event = "canceled";
      return Response.json({ object: "email", id });
    }
    return Response.json({ name: "method_not_allowed", message: "No such route" }, { status: 405 });
  });
  return {
    ...stub,
    delivered: (id) => {
      const stored = emails.get(id);
      if (stored === undefined) return undefined;
      const body = stored.body as Record<string, any>;
      return {
        from: body.from,
        to: body.to,
        cc: body.cc ?? [],
        bcc: body.bcc ?? [],
        ...(body.reply_to === undefined ? {} : { replyTo: body.reply_to }),
        subject: body.subject,
        html: body.html,
        text: body.text,
        headers: body.headers ?? {},
        tags: Object.fromEntries(
          ((body.tags ?? []) as { name: string; value: string }[]).map((tag) => [
            tag.name,
            tag.value,
          ]),
        ),
        attachments: (
          (body.attachments ?? []) as { filename: string; content: string; content_type?: string }[]
        ).map((file) => ({
          filename: file.filename,
          bytes: Uint8Array.from(atob(file.content), (char) => char.charCodeAt(0)),
          ...(file.content_type === undefined ? {} : { contentType: file.content_type }),
        })),
        ...(stored.key === null ? {} : { idempotencyKey: stored.key }),
        ...(stored.scheduledAt === undefined ? {} : { scheduledAt: new Date(stored.scheduledAt) }),
      };
    },
  };
}
