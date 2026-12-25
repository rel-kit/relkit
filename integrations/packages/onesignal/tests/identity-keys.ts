/** Identity keys made for one run, and the reading of a token as OneSignal reads it. */

export type Json =
  string | number | boolean | null | readonly Json[] | { readonly [name: string]: Json };

const CURVE = { name: "ECDSA", namedCurve: "P-256" } as const;

/** The claims of a token, once its signature was checked. */
export interface Claims {
  readonly iss?: string;
  readonly exp?: number;
  readonly identity?: { readonly external_id?: string };
}

/** Makes a key pair as OneSignal's dashboard does: the private half is a PEM text. */
export async function createIdentityKey(): Promise<{
  readonly publicKey: CryptoKey;
  readonly privateKey: string;
}> {
  const pair = await crypto.subtle.generateKey(CURVE, true, ["sign", "verify"]);
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  return { publicKey: pair.publicKey, privateKey: pem("PRIVATE KEY", der) };
}

/** Writes bytes as a PEM text. */
export function pem(label: string, der: Uint8Array): string {
  const lines =
    Buffer.from(der)
      .toString("base64")
      .match(/.{1,64}/gu) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`;
}

/** Reads a token whose signature the public key accepts; undefined for any other text. */
export async function readToken(token: string, key: CryptoKey): Promise<Claims | undefined> {
  const [header = "", claims = "", signature = ""] = token.split(".");
  if (signature === "" || jsonOf<{ readonly alg?: string }>(header).alg !== "ES256")
    return undefined;
  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    Buffer.from(signature, "base64url"),
    new TextEncoder().encode(`${header}.${claims}`),
  );
  return valid ? jsonOf<Claims>(claims) : undefined;
}

function jsonOf<Value>(part: string): Value {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Value;
}
