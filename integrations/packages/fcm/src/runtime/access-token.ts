/**
 * The access token of a service account: signed for, exchanged and kept, as
 * https://developers.google.com/identity/protocols/oauth2/service-account describes.
 */
import type { PushResult } from "relkit/notifications/provider";
import { callGoogle, retryAfterOf, type GoogleAnswer, type GoogleClient } from "./http.js";
import { signToken } from "./private-key.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
/** The longest time Google lets an assertion last. */
const ASSERTION_SECONDS = 3_600;
const EARLY_MS = 5 * 60_000;

/** The account that asks. */
export interface ServiceAccount {
  readonly clientEmail: string;
  readonly key: CryptoKey;
}

/** A token, or the outcome of the call that needed one. */
export type Access = { readonly token: string } | { readonly failed: PushResult };

/** The token shared by the calls of one adapter. */
export interface AccessTokens {
  /** The kept token until it ends, then a new one. Calls at the same time wait for one request. */
  readonly get: (signal: AbortSignal) => Promise<Access>;
  /** Forgets a token that Google no longer takes, unless another has taken its place. */
  readonly drop: (token: string) => void;
}

/**
 * Keeps the access token of one account. Five minutes before it ends a new one is asked for beside
 * the calls, which go on with the old one until it ends.
 * @param client - The `fetch`, the clock and the time limit.
 * @param account - The service account.
 * @returns The tokens.
 */
export function accessTokens(client: GoogleClient, account: ServiceAccount): AccessTokens {
  let kept: { readonly token: string; readonly endsAt: number } | undefined;
  let refreshing: Promise<Access> | undefined;

  const refresh = async (): Promise<Access> => {
    const answer = await exchange(client, account);
    const { access_token: token, expires_in: seconds } = answer?.body ?? {};
    if (answer?.status !== 200 || typeof token !== "string" || token === "")
      return { failed: failureOf(answer, client.now()) };

    const lifetime = typeof seconds === "number" ? seconds * 1_000 : 0;
    kept = { token, endsAt: client.now() + lifetime };
    return { token };
  };

  /** One request at a time, whoever asks. */
  const renewed = (): Promise<Access> =>
    (refreshing ??= refresh().finally(() => {
      refreshing = undefined;
    }));

  return {
    get: async (signal) => {
      const left = kept === undefined ? 0 : kept.endsAt - client.now();
      if (kept === undefined || left <= 0) return untilAborted(renewed(), signal);
      // Nobody waits for this one: when it fails, the next call asks again.
      if (left <= EARLY_MS) renewed().catch(() => undefined);
      return { token: kept.token };
    },
    drop: (token) => {
      if (kept?.token === token) kept = undefined;
    },
  };
}

/** Has no signal of a caller: the others may still wait for it. */
async function exchange(
  client: GoogleClient,
  { clientEmail, key }: ServiceAccount,
): Promise<GoogleAnswer | undefined> {
  const issuedAt = Math.floor(client.now() / 1_000);
  const assertion = await signToken(key, {
    iss: clientEmail,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + ASSERTION_SECONDS,
  });
  return callGoogle(client, {
    url: TOKEN_URL,
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });
}

function failureOf(answer: GoogleAnswer | undefined, now: number): PushResult {
  if (answer === undefined)
    return {
      status: "retry",
      reason: "Google gave no answer to the request for an access token",
    };
  const { status, body } = answer;
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
    const error = typeof body?.error === "string" && /^[a-z_]{1,50}$/u.test(body.error);
    return {
      status: "refused",
      scope: "connection",
      reason: `Google refused the service account: ${status}${error ? ` ${body.error}` : ""}`,
    };
  }
  const retryAfterMs = retryAfterOf(answer, now);
  return {
    status: "retry",
    reason: `Google answered ${status} to the request for an access token`,
    ...(retryAfterMs > 0 ? { retryAfterMs } : {}),
  };
}

/** Waits for work that goes on without this caller. */
function untilAborted<Value>(work: Promise<Value>, signal: AbortSignal): Promise<Value> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    void work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}
