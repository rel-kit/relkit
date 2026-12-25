/**
 * A local server that answers as OneSignal documents: create and cancel a message, and the calls
 * that create, update and delete a user. It keeps users with their tags, and while it checks
 * identities it takes only a token of the user on the user endpoints. Its `fetch` sends the calls for
 * OneSignal's host there and refuses any other address.
 */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { createIdentityKey, readToken, type Json } from "./identity-keys.js";

export const NOW = Date.parse("2026-12-25T09:00:00.000Z");
const HOST = "api.onesignal.com";

/** One request to OneSignal. */
export interface OneSignalCall {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly authorization: string | undefined;
  readonly body: Json | undefined;
}

export interface StubAnswer {
  readonly status: number;
  readonly body?: Json | string;
  readonly headers?: Readonly<Record<string, string>>;
}

type Handler = (call: OneSignalCall) => StubAnswer | undefined | Promise<StubAnswer>;

export interface OneSignalStub {
  readonly account: {
    readonly appId: string;
    readonly apiKey: string;
    readonly identityKey: string;
  };
  readonly publicKey: CryptoKey;
  /** Every request, oldest first. */
  readonly calls: OneSignalCall[];
  /** The tags of each user OneSignal knows, by external ID. */
  readonly users: Map<string, Record<string, string>>;
  readonly fetch: typeof globalThis.fetch;
  /** Answers the next calls this way; as documented for a good call where it gives nothing. */
  readonly answer: (handler?: Handler) => void;
  /** Turns the check of identities on or off, as the dashboard does. */
  readonly checkIdentity: (checking: boolean) => void;
  /** Drops every connection before an answer. */
  readonly drop: (dropping: boolean) => void;
  readonly stop: () => Promise<void>;
}

/**
 * Starts the stub with an app and keys made for this run.
 * @returns The stub.
 */
export async function startOneSignalStub(): Promise<OneSignalStub> {
  const { publicKey, privateKey } = await createIdentityKey();
  const account = {
    appId: crypto.randomUUID(),
    apiKey: `os_v2_app_${crypto.randomUUID()}`,
    identityKey: privateKey,
  };
  const calls: OneSignalCall[] = [];
  const users = new Map<string, Record<string, string>>();
  let handler: Handler | undefined;
  let checking = false;
  let dropping = false;

  const mayChange = async (call: OneSignalCall, userId: string): Promise<boolean> => {
    if (!checking) return call.authorization === `Key ${account.apiKey}`;
    const token = await readToken(call.authorization?.replace("Bearer ", "") ?? "", publicKey);
    const { iss, exp, identity } = token ?? {};
    return iss === account.appId && Number(exp) > NOW / 1_000 && identity?.external_id === userId;
  };
  const changeUser = async (call: OneSignalCall): Promise<StubAnswer> => {
    const known = /\/users\/by\/external_id\/(.+)$/u.exec(call.path)?.[1];
    const body = (call.body ?? {}) as UserBody;
    const userId = known === undefined ? body.identity?.external_id : decodeURIComponent(known);
    if (userId === undefined) return { status: 400, body: { errors: [] } };
    if (!(await mayChange(call, userId)))
      return { status: 401, body: { errors: [{ code: "auth-1", title: "Unauthorized" }] } };
    const tags = users.get(userId);
    if (known !== undefined && tags === undefined)
      return { status: 404, body: { errors: [{ code: "user-1", title: "User not found" }] } };
    if (call.method === "DELETE") {
      users.delete(userId);
      return { status: 202, body: {} };
    }
    const changed = Object.entries({ ...tags, ...body.properties?.tags });
    users.set(userId, Object.fromEntries(changed.filter(([, value]) => value !== "")));
    return { status: known === undefined && tags === undefined ? 200 : 202, body: {} };
  };
  const answerOf = async (incoming: IncomingMessage): Promise<StubAnswer> => {
    const url = new URL(incoming.url ?? "/", "http://stub");
    const text = await textOf(incoming);
    const call: OneSignalCall = {
      method: incoming.method ?? "",
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      authorization: incoming.headers.authorization,
      body: text === "" ? undefined : (JSON.parse(text) as Json),
    };
    calls.push(call);
    const chosen = await handler?.(call);
    if (chosen !== undefined) return chosen;
    if (call.path.startsWith(`/apps/${account.appId}/users`)) return changeUser(call);
    if (call.authorization !== `Key ${account.apiKey}`) return WRONG_KEY;
    return call.method === "DELETE"
      ? { status: 200, body: { success: true } }
      : { status: 200, body: { id: messageId(calls.length) } };
  };

  const server = createServer((incoming, outgoing) => {
    if (dropping) return void incoming.socket.destroy();
    void answerOf(incoming).then(({ status, body, headers }) => {
      outgoing.writeHead(status, { "content-type": "application/json", ...headers });
      outgoing.end(typeof body === "string" ? body : JSON.stringify(body ?? {}));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    account,
    publicKey,
    calls,
    users,
    fetch: ((input: string, init?: RequestInit) => {
      const { protocol, host, pathname, search } = new URL(input);
      if (protocol !== "https:" || host !== HOST)
        throw new Error("The adapter called an address that is not OneSignal's");
      return globalThis.fetch(`http://127.0.0.1:${port}${pathname}${search}`, init);
    }) as typeof globalThis.fetch,
    answer: (next) => {
      handler = next;
    },
    checkIdentity: (next) => {
      checking = next;
    },
    drop: (next) => {
      dropping = next;
    },
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

/** The ID the stub gives the message of a call, counted from 1. */
export function messageId(call: number): string {
  return `00000000-0000-4000-8000-${String(call).padStart(12, "0")}`;
}

/** https://documentation.onesignal.com/reference/push-notification says that `reference` is "only
 * emitted by the API-key auth error helpers". */
export const WRONG_KEY: StubAnswer = {
  status: 403,
  body: {
    errors: ["Please include an Authorization header with a valid API key."],
    reference: ["https://documentation.onesignal.com/docs/en/keys-and-ids"],
  },
};

interface UserBody {
  readonly identity?: { readonly external_id?: string };
  readonly properties?: { readonly tags?: Readonly<Record<string, string>> };
}

async function textOf(incoming: IncomingMessage): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of incoming) chunks.push(chunk as Uint8Array);
  return Buffer.concat(chunks).toString("utf8");
}
