/**
 * The causal token of read-your-writes across requests (Labs). After a request's write commits,
 * the server returns the primary's replication position of each written entry in the
 * `relkit-causal-token` response header and the `relkit_causal` cookie. The generated client sends
 * the header back on its next requests, and a browser sends the cookie; a read function then reads
 * from a replica only when it has replayed past that position. The token is
 * `v1.<base64url of {"entry":"position"}>`; it holds positions, never data, and a malformed token is
 * ignored, so the read falls back to the rules for a caller without one.
 * @experimental Labs: read replicas can change in any release.
 */

/** The request and response header of the token. */
export const CAUSAL_HEADER = "relkit-causal-token";
/** The cookie of the token. */
export const CAUSAL_COOKIE = "relkit_causal";

/** The positions a token carries, by entry. */
export type CausalPositions = Readonly<Record<string, string>>;

const ENTRY = /^[A-Za-z0-9_-]{1,64}$/;
const POSITION = /^[0-9A-Za-z:/.,_-]{1,2048}$/;
const MAX_TOKEN = 4096;

/**
 * Reads a token.
 * @param value - The header or cookie value.
 * @returns Its positions; empty for a missing or malformed token.
 */
export function parseCausalToken(value: string | null | undefined): CausalPositions {
  if (typeof value !== "string" || value.length > MAX_TOKEN || !value.startsWith("v1.")) return {};
  try {
    const text = atob(value.slice(3).replaceAll("-", "+").replaceAll("_", "/"));
    const parsed = JSON.parse(text) as unknown;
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
 * Writes a token.
 * @param positions - The positions by entry.
 * @returns The token text.
 */
export function formatCausalToken(positions: CausalPositions): string {
  const text = btoa(JSON.stringify(positions));
  return `v1.${text.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

/**
 * The positions a request carries: its header, else its cookie.
 * @param request - The HTTP request.
 * @returns The positions; empty without a token.
 */
export function requestCausalPositions(request: Request): CausalPositions {
  const header = request.headers.get(CAUSAL_HEADER);
  if (header !== null) return parseCausalToken(header);
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CAUSAL_COOKIE) return parseCausalToken(rest.join("="));
  }
  return {};
}

/**
 * Adds a token to a response: the header and an HTTP-only cookie for the browser.
 * @param response - The handler's response.
 * @param positions - The positions after the request's commits.
 * @param request - The request, for the cookie's `Secure` flag.
 * @returns A response with the token.
 */
export function withCausalToken(
  response: Response,
  positions: CausalPositions,
  request: Request,
): Response {
  const token = formatCausalToken(positions);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const result = new Response(response.body, response);
  result.headers.set(CAUSAL_HEADER, token);
  result.headers.append(
    "set-cookie",
    `${CAUSAL_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${secure}`,
  );
  return result;
}
