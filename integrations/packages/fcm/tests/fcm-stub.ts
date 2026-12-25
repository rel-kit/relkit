/**
 * A local server that answers as Google documents: the OAuth token endpoint, which checks the
 * signature of the assertion, the send of the HTTP v1 API and the calls of topic subscriptions. Its
 * `fetch` sends the calls for Google's two hosts there and refuses any other address.
 */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import type { Json } from "./answers.js";
import { createServiceAccount, readAssertion, type Claims } from "./service-account.js";

export const NOW = Date.parse("2026-12-25T09:00:00.000Z");

/** One request to the FCM API. */
export interface FcmRequest {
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

type Handler<Request> = (request: Request) => StubAnswer | Promise<StubAnswer>;

export interface FcmStub {
  readonly account: {
    readonly projectId: string;
    readonly clientEmail: string;
    readonly privateKey: string;
  };
  /** Every request to the FCM API, oldest first. */
  readonly requests: FcmRequest[];
  /** The claims of every token request, oldest first. */
  readonly tokenRequests: Claims[];
  readonly fetch: typeof globalThis.fetch;
  /** Answers the next calls of the FCM API this way; as documented for a good call without one. */
  readonly answer: (handler?: Handler<FcmRequest>) => void;
  /** Answers the next token requests this way. */
  readonly answerToken: (handler?: Handler<Claims>) => void;
  /** Drops every connection before an answer. */
  readonly drop: (dropping: boolean) => void;
  readonly stop: () => Promise<void>;
}

/**
 * Starts the stub with a service account made for this run.
 * @returns The stub.
 */
export async function startFcmStub(): Promise<FcmStub> {
  const { publicKey, ...account } = await createServiceAccount();
  const requests: FcmRequest[] = [];
  const tokenRequests: Claims[] = [];
  const topics = new Set<string>();
  let onFcm: Handler<FcmRequest> | undefined;
  let onToken: Handler<Claims> | undefined;
  let dropping = false;

  const token = async (body: string): Promise<StubAnswer> => {
    const form = new URLSearchParams(body);
    const claims = await readAssertion(form.get("assertion") ?? "", publicKey);
    if (claims === undefined || form.get("grant_type") !== JWT_BEARER)
      return { status: 400, body: { error: "invalid_grant" } };
    tokenRequests.push(claims);
    if (onToken !== undefined) return onToken(claims);
    return {
      status: 200,
      body: {
        access_token: `access-token-${tokenRequests.length}`,
        expires_in: 3_600,
        token_type: "Bearer",
      },
    };
  };
  const fcm = async (request: FcmRequest): Promise<StubAnswer> => {
    requests.push(request);
    if (onFcm !== undefined) return onFcm(request);
    return request.path.endsWith("/messages:send")
      ? {
          status: 200,
          body: { name: `projects/${account.projectId}/messages/${requests.length}` },
        }
      : topicAnswer(topics, request);
  };
  const answerOf = async (incoming: IncomingMessage): Promise<StubAnswer> => {
    const url = new URL(incoming.url ?? "/", "http://stub");
    const text = await textOf(incoming);
    if (url.pathname.startsWith("/oauth2.googleapis.com/")) return token(text);
    return fcm({
      method: incoming.method ?? "",
      path: url.pathname.replace("/fcm.googleapis.com", ""),
      query: Object.fromEntries(url.searchParams),
      authorization: incoming.headers.authorization,
      body: text === "" ? undefined : (JSON.parse(text) as Json),
    });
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
    requests,
    tokenRequests,
    fetch: ((input: string, init?: RequestInit) => {
      const { protocol, host, pathname, search } = new URL(input);
      if (protocol !== "https:" || !HOSTS.has(host))
        throw new Error("The adapter called an address that is not Google's");
      return globalThis.fetch(`http://127.0.0.1:${port}/${host}${pathname}${search}`, init);
    }) as typeof globalThis.fetch,
    answer: (handler) => {
      onFcm = handler;
    },
    answerToken: (handler) => {
      onToken = handler;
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

const JWT_BEARER = "urn:ietf:params:oauth:grant-type:jwt-bearer";
const HOSTS: ReadonlySet<string> = new Set(["fcm.googleapis.com", "oauth2.googleapis.com"]);

/** Keeps the subscriptions as FCM does: a second one is a 409, and one that is not there a 404
 * unless the call allows it. */
function topicAnswer(topics: Set<string>, { method, path, query }: FcmRequest): StubAnswer {
  if (method === "POST") {
    const name = `${path}/${query.topicName}`;
    if (topics.has(name))
      return { status: 409, body: { error: { code: 409, status: "ALREADY_EXISTS" } } };
    topics.add(name);
    return { status: 200, body: { name } };
  }
  const removed = topics.delete(decodeURIComponent(path));
  return removed || query.allowMissing === "true"
    ? { status: 200, body: {} }
    : { status: 404, body: { error: { code: 404, status: "NOT_FOUND" } } };
}

async function textOf(incoming: IncomingMessage): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of incoming) chunks.push(chunk as Uint8Array);
  return Buffer.concat(chunks).toString("utf8");
}
