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

/** Owned real server handle and native request/release boundary. */
export interface TestHttpListener {
  readonly purpose: RealListenerPurpose;
  readonly url: URL;
  /** The Bun server on Bun, the `node:http` server on Node. */
  readonly server: Bun.Server<undefined> | Server;
  readonly request: TestHttpRequest;
  readonly close: () => Promise<void>;
}
