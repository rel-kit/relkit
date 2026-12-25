/** The key of OneSignal's identity verification, and the tokens it signs, with Web Crypto. */

const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;
const PEM = /^-----BEGIN (EC )?PRIVATE KEY-----([A-Za-z0-9+/=\s]+)-----END \1PRIVATE KEY-----$/u;

/** OneSignal refuses a token of over an hour. Ten minutes is what a stolen one is worth at most. */
const LIFETIME_SECONDS = 600;

/** What a key that cannot be read is told to be. */
export const IDENTITY_KEY_RULE =
  "is not the private key OneSignal makes for identity verification, a PEM text for ES256";

/** A signed proof of one user. */
export interface SignedIdentity {
  readonly token: string;
  readonly expiresAt: Date;
}

/**
 * Reads the key. OneSignal's page tells to keep its line ends as `\n` or to store it in Base64:
 * https://documentation.onesignal.com/docs/en/identity-verification
 * @param value - The key as the variable has it.
 * @returns The key, or undefined when it cannot be read. The cause is left out, for it may quote it.
 */
export async function readIdentityKey(value: string): Promise<CryptoKey | undefined> {
  const text = value
    .trim()
    .replace(/^(["'])(.*)\1$/su, "$2")
    .replaceAll("\\r", "")
    .replaceAll("\\n", "\n")
    .trim();
  try {
    const pem = text.startsWith("-----") ? text : new TextDecoder().decode(bytesOf(text)).trim();
    const [, curveForm, encoded] = PEM.exec(pem) ?? [];
    if (encoded === undefined) return undefined;
    const der = bytesOf(encoded);
    const pkcs8 = curveForm === undefined ? der : wrapped(der);
    return await crypto.subtle.importKey("pkcs8", pkcs8, ALGORITHM, false, ["sign"]);
  } catch {
    return undefined;
  }
}

/**
 * Signs that a browser, or a call of this server, acts for one user.
 * @param key - The identity key.
 * @param claims - The app, the user, and the time in milliseconds.
 * @returns The token and when it ends.
 */
export async function signIdentity(
  key: CryptoKey,
  claims: { readonly appId: string; readonly userId: string; readonly now: number },
): Promise<SignedIdentity> {
  const exp = Math.floor(claims.now / 1_000) + LIFETIME_SECONDS;
  const text = new TextEncoder();
  const unsigned = [
    { alg: "ES256", typ: "JWT" },
    { iss: claims.appId, exp, identity: { external_id: claims.userId } },
  ]
    .map((part) => base64Url(text.encode(JSON.stringify(part))))
    .join(".");
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    text.encode(unsigned),
  );
  return {
    token: `${unsigned}.${base64Url(new Uint8Array(signature))}`,
    expiresAt: new Date(exp * 1_000),
  };
}

/** `SEQUENCE { INTEGER 0, SEQUENCE { ecPublicKey, prime256v1 }, … }`, without its outer header:
 * https://www.rfc-editor.org/rfc/rfc5208#section-5 */
const PKCS8_START = [
  0x02, 0x01, 0x00, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08,
  0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07,
];

/** Web Crypto reads PKCS#8 alone, and OpenSSL writes an `EC PRIVATE KEY` too. */
function wrapped(key: Uint8Array): Uint8Array<ArrayBuffer> {
  return element(0x30, [...PKCS8_START, ...element(0x04, [...key])]);
}

/** One element of DER. A key of P-256 needs no length of over one byte. */
function element(tag: number, content: readonly number[]): Uint8Array<ArrayBuffer> {
  const length = content.length < 0x80 ? [content.length] : [0x81, content.length];
  return Uint8Array.from([tag, ...length, ...content]);
}

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64.replace(/\s/gu, "")), (character) => character.charCodeAt(0));
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
