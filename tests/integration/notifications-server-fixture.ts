/**
 * Starts the application of `notifications-server-app.ts` on a database, as a built server or under
 * `relkit dev`, and drives it as a browser does: requests of a user, and subscribers to a channel.
 */
import { mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createWebSocketClient } from "@relkit/client";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { startProject } from "../../packages/cli/src/commands/start.ts";
import { startDev } from "../../packages/cli/tests/dev-reload/dev-reload.fixture.ts";
import { copyProject } from "../fixtures/cli/commands-core-fixture.ts";
import { migrate, type Dialect } from "./imported-service-dialects.ts";
import { APPLICATION_ENV, APPLICATION_FILES } from "./notifications-server-app.ts";

/** What the application answered. */
export interface Answer<Body = unknown> {
  readonly status: number;
  readonly body: Body;
}

/** A frame of a channel's stream. */
interface Frame {
  readonly kind: string;
  readonly event?: string;
  readonly payload?: unknown;
}

/** An open subscriber, and what arrived on it. */
export interface Subscriber {
  readonly events: readonly Pick<Frame, "event" | "payload">[];
  readonly close: () => void;
}

/** The started server, as the tests drive it. */
export interface NotificationsServer {
  readonly root: string;
  readonly origin: string;
  /** The process of a built server, for what measures it. */
  readonly pid?: number;
  /** The variables it was started with. */
  readonly environment: Readonly<Record<string, string>>;
  /** Everything the server wrote to its output. */
  readonly output: () => string;
  /** Sends a request as a user, or as a visitor with null. */
  readonly request: <Body>(
    user: string | null,
    method: string,
    path: string,
    body?: object,
  ) => Promise<Answer<Body>>;
  /** Subscribes to a channel as a user; it fails where the guard refuses. */
  readonly subscribe: (user: string | null, channel: string, params: object) => Promise<Subscriber>;
  readonly query: (sql: string) => Promise<readonly Record<string, unknown>[]>;
  /** Stops the server and removes the application. */
  readonly stop: () => Promise<void>;
}

/** A started process, whichever way the application runs. */
export interface Running {
  readonly origin: string;
  readonly pid?: number;
  readonly output: () => string;
  readonly stop: () => Promise<void>;
}

/** What a test changes in the application. */
export interface ServerOptions {
  readonly files?: Readonly<Record<string, string>>;
  readonly env?: Readonly<Record<string, string>>;
  /** Flags of `relkit dev`. */
  readonly flags?: readonly string[];
}

/** Writes the application, creates its tables and starts it; what fails leaves no folder behind. */
async function startedApplication(
  dialect: Dialect,
  { files = {}, env = {} }: ServerOptions,
  start: (root: string, environment: Readonly<Record<string, string>>) => Promise<Running>,
): Promise<NotificationsServer> {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  try {
    for (const [path, text] of Object.entries({ ...APPLICATION_FILES, ...files })) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), text);
    }
    // The copy links RelKit's packages alone; the application's sign-in also imports Better Auth.
    const library = "packages/better-auth/node_modules/better-auth";
    await symlink(await realpath(library), join(root, "node_modules/better-auth"), "dir");
    const environment = { ...APPLICATION_ENV, ...(await dialect.prepare(root)), ...env };
    for (const args of [["create", "--name", "all"], ["up"]]) {
      const ran = await migrate(root, environment, ...args);
      if (ran.code !== 0) throw new Error(ran.output);
    }
    return serverOf(dialect, { root, environment }, await start(root, environment));
  } catch (cause) {
    await rm(root, { recursive: true, force: true });
    throw cause;
  }
}

/**
 * Builds the application on a database, with its tables, and starts it.
 * @param dialect - The database.
 * @param options - Files added to the application, and variables of the server.
 * @returns The running server.
 */
export function notificationsServer(
  dialect: Dialect,
  options: ServerOptions = {},
): Promise<NotificationsServer> {
  return startedApplication(dialect, options, async (root, environment) => {
    const built = await buildProject({ projectRoot: root });
    if (!built.ok) throw new Error(JSON.stringify(built.diagnostics, null, 2));
    return startBuilt(root, environment);
  });
}

/**
 * Starts one more process of an application that is built, on the same database.
 * @param root - The application.
 * @param environment - The variables of the server.
 * @param healthTimeoutMs - How long it may take to answer.
 * @returns The process.
 */
export async function startBuilt(
  root: string,
  environment: Readonly<Record<string, string>>,
  healthTimeoutMs = 30_000,
): Promise<Running> {
  const output: string[] = [];
  const started = await startProject({
    projectRoot: root,
    port: 0,
    healthTimeoutMs,
    environment: { NODE_ENV: "production", ...environment },
    output: {
      stdout: (line: string) => void output.push(line),
      stderr: (line: string) => void output.push(line),
    },
  }).catch((cause: unknown) => {
    throw new Error(`The server did not start:\n${output.join("\n")}`, { cause });
  });
  return {
    origin: `http://127.0.0.1:${started.port}`,
    pid: started.process.pid,
    output: () => output.join("\n"),
    stop: () => started.stop(),
  };
}

/**
 * Runs the same application under `relkit dev`.
 * @param dialect - The database.
 * @param options - Files added to the application, and variables of the server.
 * @returns The running server, once it answers.
 */
export function notificationsDevServer(
  dialect: Dialect,
  options: ServerOptions = {},
): Promise<NotificationsServer> {
  return startedApplication(dialect, options, async (root, environment) => {
    const variables = Object.entries(environment).map(([name, value]) => `${name}=${value}\n`);
    // `bun test` sets NODE_ENV=test, which reads `.env`.
    await writeFile(join(root, ".env"), variables.join(""));
    const dev = await startDev(root, true, options.flags);
    const headers = { cookie: "user=ready" };
    for (let attempt = 0; attempt < 600; attempt += 1) {
      const answer = await dev.request("/summary", { headers }).catch(() => undefined);
      if (answer?.status === 200) return dev;
      // Without its variables the server never becomes ready.
      if (dev.output().includes("RELKIT_PROVIDER_ENV_MISSING")) break;
      await Bun.sleep(100);
    }
    await dev.stop();
    throw new Error(`relkit dev did not serve:\n${dev.output()}`);
  });
}

/** What the tests drive, whichever way the application was started. */
function serverOf(
  dialect: Dialect,
  { root, environment }: Pick<NotificationsServer, "root" | "environment">,
  { origin, pid, output, stop }: Running,
): NotificationsServer {
  const headersOf = (user: string | null) => ({
    origin,
    ...(user === null ? {} : { cookie: `user=${user}` }),
  });
  return {
    root,
    origin,
    ...(pid === undefined ? {} : { pid }),
    environment,
    output,
    request: async <Body>(user: string | null, method: string, path: string, body?: object) => {
      const response = await fetch(`${origin}${path}`, {
        method,
        headers: { "content-type": "application/json", ...headersOf(user) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: (await response.json()) as Body };
    },
    subscribe: (user, channel, params) => subscribe(origin, headersOf(user), channel, params),
    // Copied, for a Postgres row is an object of the driver.
    query: async (sql) => [...(await dialect.query(root, sql))].map((row) => ({ ...row })),
    stop: async () => {
      await stop();
      await rm(root, { recursive: true, force: true });
    },
  };
}

/** Subscribes as a browser does: the identity document, its cookies, then the socket. */
async function subscribe(
  origin: string,
  headers: Readonly<Record<string, string>>,
  channel: string,
  params: object,
): Promise<Subscriber> {
  const answered = await fetch(`${origin}/_relkit/v1/client/identity`, { headers });
  const { identityScope, sessionEpoch } = (await answered.json()) as Record<string, string>;
  const cookie = answered.headers
    .getSetCookie()
    .map((value) => value.split(";")[0]!)
    .concat(headers["cookie"] ?? [])
    .join("; ");
  const sockets: WebSocket[] = [];
  class BrowserSocket extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, { headers: { ...headers, cookie }, protocols });
      sockets.push(this);
    }
  }
  const client = createWebSocketClient({
    baseUrl: origin,
    websocket: BrowserSocket,
  }) as unknown as Record<string, (input: unknown) => Promise<AsyncIterable<Frame>>>;
  const stream = await client["relkit.realtime.subscribe"]!({
    channel,
    params,
    expectedIdentity: { identityScope, sessionEpoch },
  });
  const frames = stream[Symbol.asyncIterator]();
  const { value: first } = await frames.next();
  if (first?.kind !== "caught-up") throw new Error(`The first frame was ${JSON.stringify(first)}`);

  const events: Pick<Frame, "event" | "payload">[] = [];
  void (async () => {
    for (let next = await frames.next(); !next.done; next = await frames.next())
      if (next.value.kind === "event")
        events.push({ event: next.value.event, payload: next.value.payload });
  })().catch(() => undefined);
  return { events, close: () => sockets.forEach((socket) => socket.close()) };
}
