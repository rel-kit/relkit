/** A service account made inside the test, and the check Google makes of what it signs. */

const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;

/** The claims of an assertion, with its header. */
export interface Claims {
  readonly header: Readonly<Record<string, unknown>>;
  readonly iss: string;
  readonly scope: string;
  readonly aud: string;
  readonly iat: number;
  readonly exp: number;
}

/** Makes a key pair and the fields of its service account. The key is in no file. */
export async function createServiceAccount() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { ...RSA, modulusLength: 2_048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["sign", "verify"],
  );
  const bytes = new Uint8Array(await crypto.subtle.exportKey("pkcs8", privateKey));
  const lines =
    Buffer.from(bytes)
      .toString("base64")
      .match(/.{1,64}/gu) ?? [];
  const label = "PRIVATE KEY";
  return {
    projectId: "shop-test",
    clientEmail: "push@shop-test.iam.gserviceaccount.com",
    privateKey: [`-----BEGIN ${label}-----`, ...lines, `-----END ${label}-----`, ""].join("\n"),
    publicKey,
  };
}

/** Reads an assertion, or gives undefined when the key of the account did not sign it. */
export async function readAssertion(
  assertion: string,
  publicKey: CryptoKey,
): Promise<Claims | undefined> {
  const [header = "", claims = "", signature = ""] = assertion.split(".");
  const signed = await crypto.subtle.verify(
    RSA,
    publicKey,
    Buffer.from(signature, "base64url"),
    new TextEncoder().encode(`${header}.${claims}`),
  );
  if (!signed) return undefined;
  return { header: decoded(header), ...decoded(claims) } as Claims;
}

function decoded(part: string): Readonly<Record<string, unknown>> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}
