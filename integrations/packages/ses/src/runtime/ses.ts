/** The Amazon SES email provider over API v2 `SendEmail`, signed by the adapter. */
import { EmailProviderError, type EmailMessage, type EmailProvider } from "relkit/emails/provider";
import type { SesExtras } from "../ses.js";
import { signRequest, type SigningCredentials } from "./sign.js";

/**
 * Settings of the SES provider.
 * @experimental Emails are Labs and can change in any release.
 */
export interface SesProviderOptions {
  readonly region: string;
  readonly credentials: SigningCredentials;
  /** The configuration set of every send that names none. */
  readonly configurationSet?: string;
  /** `https://email.{region}.amazonaws.com` when left out; a test points it at a stub. */
  readonly endpoint?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly now?: () => Date;
}

/**
 * Creates the SES provider.
 * @param options - Region, keys, the default configuration set, and what a test replaces.
 * @returns The provider; it has `send` only.
 * @example const provider = createSesProvider({ region: "eu-west-1", credentials });
 * @experimental Emails are Labs and can change in any release.
 */
export function createSesProvider(options: SesProviderOptions): EmailProvider<SesExtras> {
  const { accessKeyId, secretAccessKey } = options.credentials;
  if (
    typeof accessKeyId !== "string" ||
    accessKeyId === "" ||
    typeof secretAccessKey !== "string" ||
    secretAccessKey === ""
  )
    throw new TypeError("SES credentials are empty");
  const url = `${withoutTrailingSlashes(options.endpoint ?? `https://email.${options.region}.amazonaws.com`)}/v2/email/outbound-emails`;
  const fetcher = options.fetch ?? globalThis.fetch;
  return {
    send: async (message, context) => {
      const body = JSON.stringify(sendEmailBody(message, options.configurationSet));
      const headers = await signRequest({
        method: "POST",
        url,
        headers: { "content-type": "application/json" },
        body,
        region: options.region,
        service: "ses",
        credentials: options.credentials,
        now: (options.now ?? (() => new Date()))(),
      });
      const response = await fetcher(url, {
        method: "POST",
        headers,
        body,
        signal: context.signal,
      });
      const answer = await read(response);
      if (!response.ok) {
        const type =
          response.headers.get("x-amzn-errortype") ??
          (typeof answer.__type === "string" ? answer.__type : undefined);
        const message =
          typeof answer.message === "string"
            ? answer.message
            : typeof answer.Message === "string"
              ? answer.Message
              : response.statusText;
        throw new EmailProviderError(message || `HTTP ${response.status}`, {
          status: response.status,
          ...(type === undefined
            ? {}
            : { providerCode: type.split(":", 1)[0]!.split("#").at(-1)! }),
        });
      }
      if (typeof answer.MessageId !== "string" || answer.MessageId === "")
        throw new EmailProviderError("The provider's answer has no MessageId", { status: 502 });
      return { id: answer.MessageId };
    },
  };
}

/**
 * Maps a rendered message to `SendEmail` with `Content.Simple`.
 * @experimental Emails are Labs and can change in any release.
 */
export function sendEmailBody(
  message: EmailMessage<SesExtras>,
  configurationSet?: string,
): Record<string, unknown> {
  const text = (data: string) => ({ Data: data, Charset: "UTF-8" });
  const headers = Object.entries(message.headers).map(([Name, Value]) => ({ Name, Value }));
  const tags = Object.entries(message.tags ?? {}).map(([Name, Value]) => ({ Name, Value }));
  const set = message.provider?.configurationSet ?? configurationSet;
  return {
    FromEmailAddress: message.from,
    Destination: {
      ToAddresses: message.to,
      ...(message.cc.length === 0 ? {} : { CcAddresses: message.cc }),
      ...(message.bcc.length === 0 ? {} : { BccAddresses: message.bcc }),
    },
    ...(message.replyTo === undefined ? {} : { ReplyToAddresses: [message.replyTo] }),
    Content: {
      Simple: {
        Subject: text(encodeSubject(message.subject)),
        Body: { Html: text(message.html), Text: text(message.text) },
        ...(headers.length === 0 ? {} : { Headers: headers }),
        ...(message.attachments.length === 0
          ? {}
          : {
              Attachments: message.attachments.map((file) => ({
                FileName: file.filename,
                RawContent: base64(file.bytes),
                ...(file.contentType === undefined ? {} : { ContentType: file.contentType }),
              })),
            }),
      },
    },
    ...(tags.length === 0 ? {} : { EmailTags: tags }),
    ...(set === undefined ? {} : { ConfigurationSetName: set }),
  };
}

/**
 * A subject outside 7-bit ASCII as an RFC 2047 encoded word.
 * @experimental Emails are Labs and can change in any release.
 */
export function encodeSubject(subject: string): string {
  return /^[\x20-\x7e]*$/u.test(subject)
    ? subject
    : `=?UTF-8?B?${base64(new TextEncoder().encode(subject))}?=`;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

async function read(response: Response): Promise<Record<string, unknown>> {
  const raw = await response.text();
  if (raw.trim() === "") return {};
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return { message: raw.slice(0, 200) };
  }
}

/** Drops trailing slashes with a loop: a regular expression here is slow on many slashes. */
function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
}
