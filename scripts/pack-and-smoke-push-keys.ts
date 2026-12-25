/** Keys of push providers made for one packed check: no account has them. */

/**
 * Makes the variables an FCM entry reads at startup.
 * @param prefix - What their names begin with, such as `FCM`.
 * @returns The variables.
 */
export async function fcmKeys(prefix: string): Promise<Record<string, string>> {
  return {
    [`${prefix}_PROJECT_ID`]: "relkit-smoke",
    [`${prefix}_CLIENT_EMAIL`]: "smoke@relkit-smoke.iam.gserviceaccount.com",
    [`${prefix}_PRIVATE_KEY`]: await privateKeyPem({
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    }),
  };
}

/**
 * Makes a private key.
 * @param algorithm - The kind of key.
 * @returns The key as PEM.
 */
export async function privateKeyPem(
  algorithm: RsaHashedKeyGenParams | EcKeyGenParams,
): Promise<string> {
  const { privateKey } = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", privateKey));
  return `-----BEGIN PRIVATE KEY-----\n${der.toString("base64")}\n-----END PRIVATE KEY-----`;
}
