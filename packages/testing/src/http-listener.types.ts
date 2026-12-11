import type { Server } from "node:http";
import type { TestHttpRequest } from "./http.js";

/** Native behavior requiring a real socket listener in compatibility acceptance. */
export type RealListenerPurpose = "disconnect" | "stream" | "proxy";

/** Explicit native socket identity, timeout and disconnect test policy. */
export interface TestHttpListenerOptions {
  readonly purpose?: RealListenerPurpose;
  readonly hostname?: string;
  readonly port?: number;
  readonly idleTimeout?: number;
  readonly closeTimeoutMs?: number;
}

/**
 * The server behind a listener: `Bun.Server<undefined>` when Bun's types are loaded, as in a Bun
 * project, and a `node:http` `Server` otherwise, as in an npm or pnpm project on Node. The check
 * reads the ambient `Bun` global, the way `@types/node` types its own conditional globals, so a Bun
 * project keeps the exact type it had.
 */
type TestHttpNativeServer = typeof globalThis extends { Bun: unknown }
  ? Bun.Server<undefined>
  : Server;

/** Owned real server handle and native request/release boundary. */
export interface TestHttpListener {
  readonly purpose: RealListenerPurpose;
  readonly url: URL;
  /** `Bun.Server<undefined>` where Bun's types are loaded, `node:http`'s `Server` where they are not. */
  readonly server: TestHttpNativeServer;
  readonly request: TestHttpRequest;
  readonly close: () => Promise<void>;
}
