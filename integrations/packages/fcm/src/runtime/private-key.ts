/** The private key of a service account, and the assertions it signs, with Web Crypto. */
import { base64Url } from "./base64-url.js";

const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;
const PEM = /^-----BEGIN PRIVATE KEY-----([A-Za-z0-9+/=\s]+)-----END PRIVATE KEY-----$/u;

/** What a key that cannot be read is told to be. */
export const PRIVATE_KEY_RULE =
  "is not the private_key of a service account, which starts with -----BEGIN PRIVATE KEY-----";

/**
 * Reads the key. A variable often holds it in quotes, with its line ends written as `\n`.
 * @param value - The key as the variable has it.
 * @returns The key, or undefined when it cannot be read. The cause is left out, for it may quote it.
 */
export async function readPrivateKey(value: string): Promise<CryptoKey | undefined> {
  const text = value
    .trim()
    .replace(/^(["'])(.*)\1$/su, "$2")
    .replaceAll("\\r", "")
    .replaceAll("\\n", "\n")
    .trim();
  const encoded = PEM.exec(text)?.[1];
  if (encoded === undefined) return undefined;
  try {
    const bytes = Uint8Array.from(atob(encoded.replace(/\s/gu, "")), (character) =>
      character.charCodeAt(0),
    );
    return await crypto.subtle.importKey("pkcs8", bytes, ALGORITHM, false, ["sign"]);
  } catch {
    return undefined;
  }
}

/**
 * Signs claims as a JSON Web Token with RS256.
 * @param key - The private key.
 * @param claims - The claims.
 * @returns The token.
 */
export async function signToken(
  key: CryptoKey,
  claims: Readonly<Record<string, string | number>>,
): Promise<string> {
  const text = new TextEncoder();
  const parts = [{ alg: "RS256", typ: "JWT" }, claims].map((part) =>
    base64Url(text.encode(JSON.stringify(part))),
  );
  const unsigned = parts.join(".");
  const signature = await crypto.subtle.sign(ALGORITHM, key, text.encode(unsigned));
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}
