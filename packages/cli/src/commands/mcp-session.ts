/**
 * Finds the project's running development session from the private descriptors under
 * `.relkit/connections` and authenticates it with the bridge handshake. Discovery reads
 * metadata only: it imports no project code and never removes a stale descriptor.
 */
import { Effect } from "effect";
import { causeOf } from "relkit/diagnostics/failure";
import {
  INSPECTION_HANDSHAKE_PATH,
  InspectionFiles,
  type InspectionConnectionError,
  type InspectionDescriptor,
} from "relkit/inspector-api/connection";
import { failWith } from "../cli-failure.js";
import { fail } from "../main-support.js";
import { mcpHandshake } from "./mcp-handshake.js";
import type { McpSession } from "./mcp.types.js";

const API_VERSION_HEADER = "x-relkit-api-version";
const UNUSABLE = "RELKIT_MCP_SESSION_UNUSABLE";

/**
 * Selects exactly one live session for the project.
 * @param root - Absolute application root.
 * @returns The session; fails with `RELKIT_MCP_NO_SESSION`, `RELKIT_MCP_SESSION_AMBIGUOUS`, or
 *   `RELKIT_MCP_SESSION_UNUSABLE` for one that is there and refuses, times out or cannot be read.
 */
export const discoverMcpSession = Effect.fn("Cli.mcp.discover")(function* (root: string) {
  const files = yield* InspectionFiles;
  const project = yield* files.projectId(root).pipe(Effect.mapError(unreadable));
  const listing = yield* files.list(root).pipe(Effect.mapError(unreadable));
  const answers = yield* Effect.forEach(
    listing.files.filter((file) => file.descriptor.projectId === project),
    (file) => Effect.promise(() => mcpHandshake(file.descriptor)),
    { concurrency: 4 },
  );
  const sessions = answers.flatMap((answer) =>
    answer.state === "live" ? [answer.descriptor] : [],
  );
  if (sessions.length === 0) {
    const reasons = answers.flatMap((answer) =>
      answer.state === "unusable" ? [answer.reason] : [],
    );

    return yield* Effect.fail(notUsable(reasons, listing.rejected));
  }
  if (sessions.length > 1)
    return yield* Effect.fail(
      fail(
        "RELKIT_MCP_SESSION_AMBIGUOUS",
        `Found ${sessions.length} running development sessions for this project. Stop the extra relkit dev processes, then start relkit mcp again.`,
      ),
    );
  return mcpSession(root, sessions[0]!);
});

/**
 * Builds the request function for one authenticated session.
 * @param root - Application root.
 * @param descriptor - Private descriptor that passed the handshake.
 * @returns A session whose mutations carry the generation the bridge currently serves.
 */
export function mcpSession(root: string, descriptor: InspectionDescriptor): McpSession {
  let generation: string | undefined;
  const send = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${descriptor.token}`);
    headers.set("x-relkit-project-id", descriptor.projectId);
    headers.set("x-relkit-session-id", descriptor.sessionId);
    headers.set("host", new URL(descriptor.endpoint).host);
    if (path.startsWith("/_relkit/v1")) headers.set(API_VERSION_HEADER, "1");
    if (generation !== undefined) headers.set("x-relkit-generation-id", generation);
    return fetch(new URL(path, descriptor.endpoint), { ...init, headers, redirect: "manual" });
  };
  const refresh = async () => {
    const response = await send(INSPECTION_HANDSHAKE_PATH);
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`The session answered with status ${response.status}.`);
    }

    const body = (await response.json()) as { generationId?: unknown };
    generation = typeof body.generationId === "string" ? body.generationId : undefined;
  };
  return {
    root,
    descriptor,
    request: async (path, init = {}) => {
      const method = (init.method ?? "GET").toUpperCase();
      if (method !== "GET" && generation === undefined) await refresh();
      const response = await send(path, init);
      if (response.status !== 409 || method === "GET") return response;
      await response.body?.cancel();
      await refresh();
      return send(path, init);
    },
  };
}

/** Only an answer proves a session; a file that cannot be read may be left from one that ended. */
function notUsable(reasons: readonly string[], rejected: number) {
  const files = `${rejected} of the files in .relkit/connections cannot be read, or are open to other users`;
  if (reasons.length > 0) {
    const all = rejected === 0 ? reasons : [...reasons, files];

    return fail(
      UNUSABLE,
      `A relkit dev session of this project was found, and relkit mcp cannot use it: ${all.map(withoutPeriod).join("; ")}.`,
    );
  }

  return rejected === 0
    ? noSession()
    : fail(UNUSABLE, `No usable relkit dev session of this project was found, and ${files}.`);
}

function withoutPeriod(text: string): string {
  return text.replace(/\.$/u, "");
}

/** The private folder of the sessions could not be read, which says nothing about the sessions. */
function unreadable(error: InspectionConnectionError) {
  return failWith({
    code: UNUSABLE,
    message: `The sessions in .relkit/connections could not be read (${error.operation}).`,
    causes: [causeOf(error.cause, UNUSABLE)],
  });
}

/** The coded failure that tells the agent to start the development session. */
function noSession() {
  return fail(
    "RELKIT_MCP_NO_SESSION",
    "No running relkit dev session with the Inspector bridge was found for this project. Run relkit add inspector if the project does not enable it, start relkit dev, then start relkit mcp again.",
  );
}
