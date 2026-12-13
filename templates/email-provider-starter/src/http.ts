/**
 * JSON calls to an email provider over `fetch`, with its failures as `EmailProviderError`. The
 * in-memory adapter does not use it; start here when you point the adapter at a real API. A
 * provider that takes a form instead of JSON (Mailgun) needs `FormData` in place of the body.
 */
import { EmailProviderError, type EmailOperationContext } from "relkit/emails/provider";

/** One call: the method, the path under the base URL and the JSON body, if any. */
export interface JsonCall {
  readonly method: "GET" | "POST" | "PATCH";
  readonly path: string;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

/** The base URL, the headers every call carries and the `fetch` to use. */
export interface JsonClient {
  readonly baseUrl: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly fetch: typeof globalThis.fetch;
}

/**
 * Sends one call and reads its JSON answer. A dropped connection rejects with `fetch`'s own
 * error; an answer outside 2xx rejects with `EmailProviderError` and the provider's status.
 * @param client - Base URL, headers and fetch.
 * @param call - The call.
 * @param context - The abort signal of the operation.
 * @returns The parsed answer.
 */
export async function callJson(
  client: JsonClient,
  call: JsonCall,
  context: EmailOperationContext,
): Promise<Record<string, unknown>> {
  const response = await client.fetch(client.baseUrl + call.path, {
    method: call.method,
    headers: {
      ...client.headers,
      ...(call.body === undefined ? {} : { "content-type": "application/json" }),
      ...call.headers,
    },
    ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
    signal: context.signal,
  });
  const text = await response.text();
  const answer = parse(text);
  if (!response.ok) {
    const message = typeof answer.message === "string" ? answer.message : response.statusText;
    const code =
      typeof answer.name === "string"
        ? answer.name
        : typeof answer.code === "string"
          ? answer.code
          : undefined;
    throw new EmailProviderError(message || `HTTP ${response.status}`, {
      status: response.status,
      ...(code === undefined ? {} : { providerCode: code }),
    });
  }
  return answer;
}

/** Encodes bytes as Base64 without Node's Buffer. */
export function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

/** Reads a string field of an answer, failing when the provider left it out. */
export function field(answer: Record<string, unknown>, name: string): string {
  const value = answer[name];
  if (typeof value !== "string" || value === "")
    throw new EmailProviderError(`The provider's answer has no ${name}`, { status: 502 });
  return value;
}

function parse(text: string): Record<string, unknown> {
  if (text.trim() === "") return {};
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : { data: value };
  } catch {
    return { message: text.slice(0, 200) };
  }
}
