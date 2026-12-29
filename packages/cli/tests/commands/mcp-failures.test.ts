/** Why `relkit mcp` cannot use a session that is there, and what its tools say when it is lost. */
import { afterEach, expect, test } from "bun:test";
import { Effect } from "effect";
import { InspectionFiles, type InspectionDescriptor } from "relkit/inspector-api/connection";
import { rethrowMissingServer } from "../../src/command-dispatch-tools.js";
import { discoverMcpSession } from "../../src/commands/mcp-session.js";
import { mcpHandshake } from "../../src/commands/mcp-handshake.js";
import { mcpTools } from "../../src/commands/mcp-tools.js";
import type { McpCommandResult, McpSession } from "../../src/commands/mcp.types.js";

const servers: { stop: (force: boolean) => unknown }[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) {
    server.stop(true);
  }
});

function descriptor(endpoint: string): InspectionDescriptor {
  return {
    endpoint,
    token: "private-token",
    projectId: "sha256:project",
    sessionId: "session",
  } as unknown as InspectionDescriptor;
}

function answering(answer: () => Response | Promise<Response>): InspectionDescriptor {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: answer });
  servers.push(server);

  return descriptor(`http://127.0.0.1:${server.port}`);
}

test("a session that ended is not one that cannot be used", async () => {
  const gone = answering(() => new Response());
  servers.splice(0).forEach((server) => server.stop(true));

  expect(await mcpHandshake(gone)).toEqual({ state: "ended" });
});

test("refused credentials are named, without the credentials", async () => {
  const answer = await mcpHandshake(answering(() => new Response("", { status: 401 })));

  expect(answer).toMatchObject({ state: "unusable" });
  expect(JSON.stringify(answer)).toContain("401");
  expect(JSON.stringify(answer)).not.toContain("private-token");
});

test("an answer of another version is named", async () => {
  const answer = await mcpHandshake(answering(() => Response.json({ protocol: 99 })));

  expect(JSON.stringify(answer)).toContain("differ in version");
});

test("a session that does not answer in time is named", async () => {
  const answer = await mcpHandshake(answering(() => new Promise<Response>(() => undefined)));

  expect(JSON.stringify(answer)).toContain("did not answer within 2 seconds");
});

const failing: McpSession = {
  root: "/app",
  descriptor: descriptor("http://127.0.0.1:1"),
  request: () => Promise.reject(new Error("The session answered with status 503.")),
};

function run(name: string, result?: McpCommandResult) {
  const command = () => Promise.resolve(result!);
  const records = { sync: () => failing.request("/").then(() => undefined), records: () => [] };
  const tool = mcpTools(failing, records, { check: command, add: command }).find(
    (entry) => entry.name === name,
  );

  return tool!.run({ id: "one" });
}

test.each(["diagnostics", "requests", "request_trace"])(
  "%s says why the session was lost",
  async (name) => {
    const { isError, value } = await run(name);

    expect(isError).toBe(true);
    expect(value).toMatchObject({ code: "RELKIT_MCP_SESSION_LOST" });
    expect(JSON.stringify(value)).toContain("status 503");
  },
);

test("a command that was stopped for its time says so", async () => {
  const { isError, value } = await run("check", {
    exitCode: 143,
    output: "",
    stderr: "",
    stoppedAfterMinutes: 5,
  });

  expect(isError).toBe(true);
  expect(value).toMatchObject({ code: "RELKIT_MCP_COMMAND_TIMEOUT", exitCode: 143 });
});

function discovered(rejected: number, ...descriptors: readonly InspectionDescriptor[]) {
  const files = {
    projectId: () => Effect.succeed("sha256:project"),
    list: () =>
      Effect.succeed({
        rejected,
        files: descriptors.map((one) => ({ path: "", descriptor: one })),
      }),
  } as unknown as InspectionFiles["Service"];

  return Effect.runPromise(
    discoverMcpSession("/app").pipe(Effect.provideService(InspectionFiles, files), Effect.flip),
  );
}

test("a session that refuses is unusable, not missing", async () => {
  const failure = await discovered(
    0,
    answering(() => new Response("", { status: 401 })),
  );

  expect(failure).toMatchObject({ code: "RELKIT_MCP_SESSION_UNUSABLE" });
  expect(failure.message).toContain("was found, and relkit mcp cannot use it");
});

test("a file that cannot be read does not prove a session", async () => {
  const failure = await discovered(1);

  expect(failure).toMatchObject({ code: "RELKIT_MCP_SESSION_UNUSABLE" });
  expect(failure.message).toContain("No usable relkit dev session");
  expect(await discovered(0)).toMatchObject({ code: "RELKIT_MCP_NO_SESSION" });
});

test("only the server package that is not there is a missing server", () => {
  const missing = Object.assign(
    new Error("Cannot find package '@modelcontextprotocol/server' imported from /cli/mcp.js"),
    { code: "ERR_MODULE_NOT_FOUND" },
  );
  const other = new Error("Unexpected token");

  expect(() => rethrowMissingServer(missing)).toThrow("which is not installed");
  expect(() => rethrowMissingServer(other)).toThrow(other);
});
