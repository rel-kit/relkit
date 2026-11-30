/**
 * The Vercel function entry drains the durable backend after each response. That drain runs in
 * the background, so its failure must never become an unhandled rejection, which ends a Node
 * process: with or without the request context through which Vercel provides `waitUntil`, the
 * entry catches and logs it. Runs the generated entry on Node against a stub server.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vercelFunctionEntry } from "../src/commands/deploy-init-vercel-entry.js";

const roots: string[] = [];

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/** A built server whose drain fails, as it does while a cold instance's providers are not ready. */
const SERVER = `export async function activateRelkitApplication() {
  return {
    fetch: async () => new Response("ok"),
    ready: async () => {},
    drain: async () => { throw new Error("drain failed: providers are not ready"); },
  };
}
`;

/**
 * Serves one request through the generated entry on Node and waits for the background drain.
 * @param withContext - Whether Vercel's request context with `waitUntil` is present.
 * @returns The process's exit code and output.
 */
async function serveOnce(withContext: boolean) {
  const root = await mkdtemp(join(tmpdir(), "relkit-vercel-entry-"));
  roots.push(root);
  await mkdir(join(root, "api"));
  await mkdir(join(root, ".relkit", "build", "server"), { recursive: true });
  await writeFile(join(root, "api", "relkit.mjs"), vercelFunctionEntry());
  await writeFile(join(root, ".relkit", "build", "server", "index.js"), SERVER);
  await writeFile(
    join(root, "probe.mjs"),
    `const waited = [];
${withContext ? `globalThis[Symbol.for("@vercel/request-context")] = { get: () => ({ waitUntil: (work) => waited.push(work) }) };` : ""}
const entry = await import("./api/relkit.mjs");
const response = await entry.GET(new Request("https://app.example/orders"));
await Promise.all(waited);
await new Promise((resolve) => setTimeout(resolve, 100));
console.log("status " + response.status + " waited " + waited.length);
`,
  );
  const child = Bun.spawn(["node", "probe.mjs"], { cwd: root, stdout: "pipe", stderr: "pipe" });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code, output: stdout + stderr };
}

test("a failed drain without Vercel's request context is logged, not an unhandled rejection", async () => {
  const { code, output } = await serveOnce(false);
  expect(output).toContain("status 200 waited 0");
  expect(output).toContain("drain failed: providers are not ready");
  expect(code).toBe(0);
});

test("a failed drain handed to waitUntil settles and is logged", async () => {
  const { code, output } = await serveOnce(true);
  expect(output).toContain("status 200 waited 1");
  expect(output).toContain("drain failed: providers are not ready");
  expect(code).toBe(0);
});
