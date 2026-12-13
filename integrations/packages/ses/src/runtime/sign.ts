/** AWS Signature Version 4 for one request, with Web Crypto and no AWS SDK. */

/**
 * The keys a request is signed with.
 * @experimental Emails are Labs and can change in any release.
 */
export interface SigningCredentials {
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly sessionToken?: string;
}

/**
 * One request to sign.
 * @experimental Emails are Labs and can change in any release.
 */
export interface SigningRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly region: string;
  readonly service: string;
  readonly credentials: SigningCredentials;
  readonly now: Date;
}

/**
 * Signs a request: adds `host`, `x-amz-date`, the session token when there is one, and
 * `authorization`, and signs every header it returns.
 * @param request - The request, its region, service, keys and time.
 * @returns The headers to send.
 * @example const headers = await signRequest({ method: "GET", url, headers: {}, body: "", region, service: "ses", credentials, now: new Date() });
 * @experimental Emails are Labs and can change in any release.
 */
export async function signRequest(request: SigningRequest): Promise<Record<string, string>> {
  const url = new URL(request.url);
  const amzDate = request.now.toISOString().replace(/[:-]|\.\d{3}/gu, "");
  const date = amzDate.slice(0, 8);
  const headers: Record<string, string> = { host: url.host, "x-amz-date": amzDate };
  for (const [name, value] of Object.entries(request.headers)) headers[name.toLowerCase()] = value;
  if (request.credentials.sessionToken !== undefined)
    headers["x-amz-security-token"] = request.credentials.sessionToken;
  const names = Object.keys(headers).sort();
  const signedHeaders = names.join(";");
  const canonical = [
    request.method.toUpperCase(),
    url.pathname === "" ? "/" : url.pathname,
    [...url.searchParams.entries()]
      .map(([name, value]) => `${encode(name)}=${encode(value)}`)
      .sort()
      .join("&"),
    names.map((name) => `${name}:${headers[name]!.trim().replace(/\s+/gu, " ")}\n`).join(""),
    signedHeaders,
    await hash(request.body),
  ].join("\n");
  const scope = `${date}/${request.region}/${request.service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await hash(canonical)}`;
  let key = await hmac(`AWS4${request.credentials.secretAccessKey}`, date);
  for (const part of [request.region, request.service, "aws4_request"]) key = await hmac(key, part);
  const signature = hex(await hmac(key, stringToSign));
  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${request.credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

function encode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/gu,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

async function hmac(keyValue: string | ArrayBuffer, value: string): Promise<ArrayBuffer> {
  const data = typeof keyValue === "string" ? new TextEncoder().encode(keyValue) : keyValue;
  const key = await crypto.subtle.importKey("raw", data, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
}

async function hash(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

function hex(value: ArrayBuffer): string {
  return [...new Uint8Array(value)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
