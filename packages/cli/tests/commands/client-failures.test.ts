/** What `relkit client` says about a wrong address, a server that is gone and a broken local file. */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONTRACT_VERSION } from "relkit/contracts";
import { runCli } from "../../src/main.js";

const closing: (() => Promise<unknown>)[] = [];

afterEach(async () => {
  await Promise.all(closing.splice(0).map((close) => close()));
});

const HASH = `sha256:${"a".repeat(64)}`;

const CONTRACT = JSON.stringify({
  protocol: "relkit.client-contract",
  version: CONTRACT_VERSION,
  graphHash: HASH,
  publicFingerprint: HASH,
  procedures: [],
});

async function serve(): Promise<string> {
  const server = createServer((_request, response) => response.end(CONTRACT));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closing.push(() => new Promise((resolve) => server.close(resolve)));

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function folder(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-client-failure-"));
  closing.push(() => rm(root, { recursive: true, force: true }));

  return root;
}

async function client(action: string, url: string, out: string) {
  const stdout: string[] = [];
  const code = await runCli(["client", action, url, "--out", out, "--json"], {
    installSignalHandlers: false,
    io: { stdout: (line) => stdout.push(line), stderr: () => undefined },
  });

  return { code, failure: JSON.parse(stdout.join("\n")).error };
}

test("a mistyped address is a mistake in the command line", async () => {
  const { code, failure } = await client("pull", "localhost", await folder());

  expect(code).toBe(2);
  expect(failure).toMatchObject({
    code: "RELKIT_CLIENT_URL_INVALID",
    message: '"localhost" is not a URL.',
  });
});

test("a server that does not answer is named, without what its address carries", async () => {
  const { code, failure } = await client("pull", "http://user:hidden@127.0.0.1:1", await folder());

  expect(code).toBe(1);
  expect(failure.code).toBe("RELKIT_CLIENT_PULL_FAILED");
  expect(failure.message).toContain("127.0.0.1:1");
  expect(JSON.stringify(failure)).not.toContain("hidden");
  expect(failure.causes).toHaveLength(1);
});

test("check tells a broken contract from a missing one", async () => {
  const [url, out] = await Promise.all([serve(), folder()]);
  expect((await client("check", url, out)).failure.code).toBe("RELKIT_CLIENT_CONTRACT_MISSING");

  await writeFile(join(out, "client-contract.json"), "{ broken");
  const { code, failure } = await client("check", url, out);

  expect(code).toBe(1);
  expect(failure.code).toBe("RELKIT_CLIENT_CONTRACT_INVALID");
  expect(failure.message).toContain("client-contract.json is not usable. It is not valid JSON:");
});

test("a pull that cannot write a file leaves no contract that would pass the check", async () => {
  const [url, out] = await Promise.all([serve(), folder()]);
  await mkdir(join(out, "contract.ts"));
  expect((await client("pull", url, out)).code).toBe(1);
  expect((await client("check", url, out)).failure.code).toBe("RELKIT_CLIENT_CONTRACT_MISSING");
});
