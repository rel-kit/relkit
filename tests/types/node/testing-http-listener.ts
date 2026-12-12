/**
 * The listener's `server` in a project without Bun's types, as an npm or pnpm project on Node
 * sees it: `node:http`'s `Server`. This project loads only Node's types and reads
 * `@relkit/testing`'s published declarations. It fails if the type resolved to Bun's server, and
 * if it degraded to `any`.
 */
import type { Server } from "node:http";
import type { TestHttpListener } from "@relkit/testing";

declare const listener: TestHttpListener;
const server: Server = listener.server;
const listening: boolean = listener.server.listening;
// @ts-expect-error node:http's Server has no stop(); Bun's server has.
void listener.server.stop(true);
void [server, listening];
