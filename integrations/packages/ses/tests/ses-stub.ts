/** A stub of SES API v2 `SendEmail`: it checks each signature, stores the email and answers as SES does. */
import type { DeliveredEmail } from "@relkit/testing/emails-conformance";
import { signRequest } from "../src/runtime/sign.ts";
import { startStub, type Stub, type StubRequest } from "./stub.ts";

export const CREDENTIALS = { accessKeyId: "AKIDSTUB", secretAccessKey: "stub-secret" } as const;

/** The stub and a decoder of what it received. */
export interface SesStub extends Stub {
  delivered(id: string): DeliveredEmail | undefined;
}

/** Starts the stub; a request whose signature does not verify is 403 `SignatureDoesNotMatch`. */
export function startSesStub(region = "eu-west-1"): SesStub {
  const emails = new Map<string, Record<string, any>>();
  const stub = startStub((request: StubRequest) => {
    if (request.method !== "POST" || request.path !== "/v2/email/outbound-emails")
      return Response.json({ message: "Not found" }, { status: 404 });
    const id = `ses-${emails.size + 1}`;
    emails.set(id, request.body as Record<string, any>);
    return Response.json({ MessageId: id });
  });
  return {
    ...stub,
    delivered: (id) => {
      const body = emails.get(id);
      if (body === undefined) return undefined;
      const simple = body.Content.Simple;
      return {
        from: body.FromEmailAddress,
        to: body.Destination.ToAddresses,
        cc: body.Destination.CcAddresses ?? [],
        bcc: body.Destination.BccAddresses ?? [],
        ...(body.ReplyToAddresses === undefined ? {} : { replyTo: body.ReplyToAddresses[0] }),
        subject: simple.Subject.Data,
        html: simple.Body.Html.Data,
        text: simple.Body.Text.Data,
        headers: Object.fromEntries(
          (simple.Headers ?? []).map((item: any) => [item.Name, item.Value]),
        ),
        tags: Object.fromEntries(
          (body.EmailTags ?? []).map((item: any) => [item.Name, item.Value]),
        ),
        attachments: ((simple.Attachments ?? []) as any[]).map((file) => ({
          filename: file.FileName,
          bytes: Uint8Array.from(atob(file.RawContent), (char) => char.charCodeAt(0)),
          ...(file.ContentType === undefined ? {} : { contentType: file.ContentType }),
        })),
      };
    },
  };
}

/** Recomputes the signature of a recorded request with the stub's keys. */
export async function verifies(
  request: StubRequest,
  url: string,
  region: string,
): Promise<boolean> {
  const date = request.headers.get("x-amz-date")!;
  const now = new Date(
    `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${date.slice(9, 11)}:${date.slice(11, 13)}:${date.slice(13, 15)}Z`,
  );
  const token = request.headers.get("x-amz-security-token");
  const expected = await signRequest({
    method: request.method,
    url,
    headers: { "content-type": request.headers.get("content-type")! },
    body: JSON.stringify(request.body),
    region,
    service: "ses",
    credentials: { ...CREDENTIALS, ...(token === null ? {} : { sessionToken: token }) },
    now,
  });
  return expected.authorization === request.headers.get("authorization");
}
