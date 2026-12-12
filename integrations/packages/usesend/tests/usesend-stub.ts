/** A stub of useSend's API under `/api/v1`: it stores each email and answers as useSend does. */
import type { DeliveredEmail } from "@relkit/testing/emails-conformance";
import { startStub, type Stub, type StubRequest } from "./stub.ts";

interface Stored {
  readonly body: Record<string, any>;
  readonly key: string | null;
  events: { status: string; createdAt: string }[];
  scheduledAt: string | undefined;
}

/** The stub and a decoder of what it received. */
export interface UsesendStub extends Stub {
  delivered(id: string): DeliveredEmail | undefined;
}

/** Starts the stub. */
export function startUsesendStub(): UsesendStub {
  const emails = new Map<string, Stored>();
  let clock = 0;
  const at = () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString();
  const accept = (body: Record<string, any>, key: string | null) => {
    const id = `us_${emails.size + 1}`;
    const scheduledAt = body.scheduledAt as string | undefined;
    emails.set(id, {
      body,
      key,
      scheduledAt,
      events: [{ status: scheduledAt === undefined ? "SENT" : "SCHEDULED", createdAt: at() }],
    });
    return id;
  };
  const stub = startStub((request: StubRequest) => {
    if (!request.path.startsWith("/api/v1/")) return new Response("Not found", { status: 404 });
    const rest = request.path.slice("/api/v1".length);
    if (request.method === "POST" && rest === "/emails")
      return Response.json({
        emailId: accept(
          request.body as Record<string, any>,
          request.headers.get("idempotency-key"),
        ),
      });
    if (request.method === "POST" && rest === "/emails/batch")
      return Response.json({
        data: (request.body as Record<string, any>[]).map((item) => ({
          emailId: accept(item, null),
        })),
      });
    const [, , id, action] = rest.split("/");
    const stored = id === undefined ? undefined : emails.get(id);
    if (stored === undefined)
      return Response.json({ code: "NOT_FOUND", message: "Email not found" }, { status: 404 });
    const scheduled = stored.events.at(-1)?.status === "SCHEDULED";
    if (request.method === "GET")
      return Response.json({
        id,
        scheduledAt: stored.scheduledAt ?? null,
        emailEvents: [...stored.events].reverse(),
      });
    if (!scheduled)
      return Response.json(
        { code: "BAD_REQUEST", message: "Email is not scheduled" },
        { status: 400 },
      );
    if (request.method === "PATCH") {
      stored.scheduledAt = (request.body as { scheduledAt: string }).scheduledAt;
      return Response.json({ emailId: id });
    }
    if (request.method === "POST" && action === "cancel") {
      stored.events.push({ status: "CANCELLED", createdAt: at() });
      return Response.json({ emailId: id });
    }
    return Response.json({ code: "METHOD_NOT_ALLOWED", message: "No such route" }, { status: 405 });
  });
  return {
    ...stub,
    delivered: (id) => {
      const stored = emails.get(id);
      if (stored === undefined) return undefined;
      const body = stored.body;
      return {
        from: body.from,
        to: body.to,
        cc: body.cc ?? [],
        bcc: body.bcc ?? [],
        ...(body.replyTo === undefined ? {} : { replyTo: body.replyTo }),
        subject: body.subject,
        html: body.html,
        text: body.text,
        headers: body.headers ?? {},
        attachments: ((body.attachments ?? []) as { filename: string; content: string }[]).map(
          (file) => ({
            filename: file.filename,
            bytes: Uint8Array.from(atob(file.content), (char) => char.charCodeAt(0)),
          }),
        ),
        ...(stored.key === null ? {} : { idempotencyKey: stored.key }),
        ...(stored.scheduledAt === undefined ? {} : { scheduledAt: new Date(stored.scheduledAt) }),
      };
    },
  };
}
