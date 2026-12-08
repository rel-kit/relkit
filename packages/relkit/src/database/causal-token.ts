/**
 * The causal token of read-your-writes across requests (Labs). After a request's write commits,
 * the server returns the primary's replication position of each written entry in the
 * `relkit-causal-token` response header and the `relkit_causal` cookie. The generated client sends
 * the header back on its next requests, and a browser sends the cookie; a read function then reads
 * from a replica only when it has replayed past that position. The token is
 * `v1.<payload>.<signature>`: the payload is the base64url of `{"entry":"position"}` and the
 * signature the base64url of an HMAC-SHA256 over `v1.<payload>` with the application's key. It
 * holds positions, never data. A token with a bad signature, another version or an unreadable
 * payload counts as no token, so the read follows the rules for a caller without one: without the
 * signature, anyone could send a position no replica reaches and move their reads to the primary.
 * @experimental Labs: read replicas can change in any release.
 */
import type { CausalKeys } from "./causal-keys.js";

/** The request and response header of the token. */
export const CAUSAL_HEADER = "relkit-causal-token";
/** The cookie of the token. */
export const CAUSAL_COOKIE = "relkit_causal";

/** The positions a token carries, by entry. */
export type CausalPositions = Readonly<Record<string, string>>;

const ENTRY = /^[A-Za-z0-9_-]{1,64}$/;
const POSITION = /^[0-9A-Za-z:/.,_-]{1,2048}$/;
const MAX_TOKEN = 4096;
const VERSION = "v1";

/**
 * Reads a token.
 * @param value - The header or cookie value.
 * @param keys - The server's keys.
 * @returns Its positions; empty for a missing token, one this server did not sign, another
 * version or an unreadable payload.
 */
export async function parseCausalToken(
  value: string | null | undefined,
  keys: CausalKeys,
): Promise<CausalPositions> {
  if (typeof value !== "string" || value.length > MAX_TOKEN) return {};
  const [version, payload, signature, ...rest] = value.split(".");
  if (version !== VERSION || payload === undefined || signature === undefined || rest.length > 0)
    return {};
  try {
    if (!(await signedBy(keys, `${version}.${payload}`, fromBase64Url(signature)))) return {};
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [entry, position] of Object.entries(parsed).slice(0, 16))
      if (ENTRY.test(entry) && typeof position === "string" && POSITION.test(position))
        result[entry] = position;
    return result;
  } catch {
    return {};
  }
}

/**
 * Writes a token, signed with the current key.
 * @param positions - The positions by entry.
 * @param keys - The server's keys.
 * @returns The token text.
 */
export async function formatCausalToken(
  positions: CausalPositions,
  keys: CausalKeys,
): Promise<string> {
  const signed = `${VERSION}.${toBase64Url(new TextEncoder().encode(JSON.stringify(positions)))}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    keys.current,
    new TextEncoder().encode(signed),
  );
  return `${signed}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * Whether one of the server's keys signed the text: the current key, or the one before a rotation.
 * @param keys - The server's keys.
 * @param signed - The version and the payload.
 * @param signature - The signature bytes.
 * @returns True for a signature of either key.
 */
async function signedBy(
  keys: CausalKeys,
  signed: string,
  signature: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  const data = new TextEncoder().encode(signed);
  for (const key of [keys.current, keys.previous])
    if (key !== undefined && (await crypto.subtle.verify("HMAC", key, signature, data)))
      return true;
  return false;
}

/** Encodes bytes as base64url without padding. */
function toBase64Url(bytes: Uint8Array): string {
  const text = btoa(String.fromCharCode(...bytes));
  return text.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Decodes base64url text; throws for text that is not base64url. */
function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new TypeError("not base64url");
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/**
 * The positions a request carries: its header, else its cookie.
 * @param request - The HTTP request.
 * @param keys - The server's keys.
 * @returns The positions; empty without a token this server signed.
 */
export async function requestCausalPositions(
  request: Request,
  keys: CausalKeys,
): Promise<CausalPositions> {
  const header = request.headers.get(CAUSAL_HEADER);
  if (header !== null) return parseCausalToken(header, keys);
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CAUSAL_COOKIE) return parseCausalToken(rest.join("="), keys);
  }
  return {};
}

/**
 * Adds a token to a response: the header and an HTTP-only cookie for the browser.
 * @param response - The handler's response.
 * @param positions - The positions after the request's commits.
 * @param request - The request, for the cookie's `Secure` flag.
 * @param keys - The server's keys.
 * @returns A response with the token.
 */
export async function withCausalToken(
  response: Response,
  positions: CausalPositions,
  request: Request,
  keys: CausalKeys,
): Promise<Response> {
  const token = await formatCausalToken(positions, keys);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const result = new Response(response.body, response);
  result.headers.set(CAUSAL_HEADER, token);
  result.headers.append(
    "set-cookie",
    `${CAUSAL_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${secure}`,
  );
  return result;
}
