/** Signs and checks Moyasar webhook bodies: HMAC-SHA256 of the request bytes, as lowercase hex. */

const encoder = new TextEncoder();

/**
 * Signs a webhook body with the shared secret.
 * @param secret - The webhook secret both sides hold.
 * @param body - The request bytes, exactly as sent.
 * @returns The signature as lowercase hex.
 * @example const signature = await signBody("secret", new TextEncoder().encode("{}"));
 */
export async function signBody(secret: string, body: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, body));
  return Array.from(mac, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Compares a received signature with the expected one in time that does not depend on where they differ.
 * @param received - The signature the request carries.
 * @param expected - The signature of the body.
 * @returns Whether they are equal.
 * @example sameSignature("ab", "ab"); // true
 */
export function sameSignature(received: string, expected: string): boolean {
  if (received.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1)
    difference |= received.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
}
