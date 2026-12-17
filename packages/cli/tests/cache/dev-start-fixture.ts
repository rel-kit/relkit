/**
 * Runs `relkit dev` from source on a copied fixture for the cached-start tests: it waits for
 * "Ready" and reads the API address.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";

const BIN = resolve(import.meta.dir, "../../src/bin.ts");

/** A running `relkit dev`. */
export interface RunningDev {
  readonly child: ChildProcess;
  /** API address printed at readiness. */
  readonly url: string;
  readonly output: () => string;
  readonly stop: () => Promise<void>;
}

/**
 * Starts `relkit dev --timings` and waits for readiness.
 * @param root - Project root and working directory.
 * @param env - Extra environment.
 * @returns The running command.
 */
export async function startDev(
  root: string,
  env: Readonly<Record<string, string>> = {},
): Promise<RunningDev> {
  const child = spawn(process.execPath, [BIN, "dev", "--timings"], {
    cwd: root,
    env: { ...process.env, PORT: "0", NO_COLOR: "1", ...env },
    detached: true,
  });
  let text = "";
  child.stdout?.on("data", (chunk: Buffer) => (text += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (text += chunk.toString()));
  const deadline = Date.now() + 90_000;
  while (!/\bReady\b/u.test(text)) {
    if (child.exitCode !== null || Date.now() > deadline)
      throw new Error(`relkit dev did not become ready:\n${text}`);
    await new Promise((done) => setTimeout(done, 5));
  }
  while (!/API\s+http:\/\/\S+/u.test(text)) await new Promise((done) => setTimeout(done, 5));
  const url = /API\s+(http:\/\/\S+)/u.exec(text)![1]!;
  return {
    child,
    url,
    output: () => text,
    stop: async () => {
      if (child.exitCode !== null) return;
      const closed = new Promise((done) => child.once("close", done));
      process.kill(-child.pid!, "SIGINT");
      await closed;
    },
  };
}

/**
 * Fetches a path until its body passes a test.
 * @param url - Base address.
 * @param path - Request path.
 * @param accept - Body test.
 * @param timeout - Milliseconds.
 * @returns The accepted body.
 */
export async function bodyWhen(
  url: string,
  path: string,
  accept: (body: string) => boolean,
  timeout = 60_000,
): Promise<string> {
  const deadline = Date.now() + timeout;
  let last = "";
  while (Date.now() < deadline) {
    last = await fetch(`${url}${path}`).then(
      (response) => response.text(),
      () => "",
    );
    if (accept(last)) return last;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error(`No accepted body from ${path}; last: ${last}`);
}
