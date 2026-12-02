// Run by `bun` and by `node` directly: starts `relkit dev` and `relkit mcp` on that runtime, speaks
// MCP over standard input as a coding agent does, and calls tools of the running application.
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const project = fileURLToPath(new URL("..", import.meta.url));
const cli = fileURLToPath(new URL("../../../packages/cli/dist/bin.js", import.meta.url));
const runtime = process.versions.bun
  ? `bun ${process.versions.bun}`
  : `node ${process.versions.node}`;

const probe = createServer().listen(0, "127.0.0.1");
await new Promise((resolve) => probe.once("listening", resolve));
const { port } = probe.address();
await new Promise((resolve) => probe.close(resolve));

// `relkit dev` checks its own versions without a token, so the production server's is left out.
const { RELKIT_INTERNAL_ENDPOINT_TOKEN: _token, ...environment } = process.env;
const dev = spawn(process.execPath, [cli, "dev"], {
  cwd: project,
  env: { ...environment, PORT: String(port), BETTER_AUTH_URL: `http://127.0.0.1:${port}` },
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
for (const stream of [dev.stdout, dev.stderr]) stream.on("data", (data) => (output += data));
const exited = new Promise((resolve) => dev.once("exit", resolve));

/**
 * Calls one tool and returns the text it answered with.
 * @param client - Connected MCP client. @param name - Tool name. @param args - Tool input.
 */
async function call(client, name, args) {
  const result = await client.callTool({ name, arguments: args });
  const text = JSON.stringify(result);
  assert.notEqual(result.isError, true, `${name}: ${text}`);
  return text;
}

try {
  for (let attempt = 0; ; attempt += 1) {
    const ready = await fetch(`http://127.0.0.1:${port}/_relkit/v1/health/ready`).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) break;
    assert.ok(dev.exitCode === null && attempt < 240, "relkit dev did not serve");
    await sleep(250);
  }
  const client = new Client({ name: "core-app", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [cli, "mcp"],
      cwd: project,
      env: environment,
    }),
  );
  const names = (await client.listTools()).tools.map((tool) => tool.name);
  for (const name of ["graph", "diagnostics", "request_trace", "invoke_function", "check", "add"])
    assert.ok(names.includes(name), `${name} is listed`);
  assert.match(await call(client, "graph", { collection: "functions" }), /greeting\.greet/u);
  assert.match(
    await call(client, "invoke_function", { functionId: "greeting.greet", input: { name: "Ada" } }),
    /Welcome, Ada!/u,
  );
  await client.close();
  console.log(`relkit dev and relkit mcp passed on ${runtime}`);
} catch (error) {
  console.error(output.slice(-4_000));
  throw error;
} finally {
  dev.kill("SIGINT");
  await exited;
}
