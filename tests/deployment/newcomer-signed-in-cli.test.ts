/**
 * The Vercel and Cloudflare newcomer tests run with a token in CI and with the developer's signed-in
 * CLI locally, as the Railway test does. These tests prove the signed-in path against stubs: the
 * Vercel token comes from the CLI's stored `vercel login` session when `VERCEL_TOKEN` is not set,
 * and the Cloudflare driver counts a `wrangler login` session as signed in.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cloudflareDriver } from "../../scripts/cloudflare-newcomer/cloudflare.ts";
import { vercelToken } from "../../scripts/vercel-newcomer/vercel.ts";

const temporary: string[] = [];

afterEach(async () => {
  for (const directory of temporary.splice(0))
    await rm(directory, { recursive: true, force: true });
});

/**
 * Creates a CLI data directory holding an `auth.json`.
 * @param token - Token the stored session holds.
 * @returns The directory.
 */
async function signedInDirectory(token: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-vercel-cli-"));
  temporary.push(root);
  const directory = join(root, "com.vercel.cli");
  await mkdir(directory);
  await writeFile(join(directory, "auth.json"), JSON.stringify({ token }));
  return directory;
}

test("the Vercel token comes from the signed-in CLI when VERCEL_TOKEN is not set", async () => {
  const missing = join(tmpdir(), "relkit-no-such-vercel-cli");
  const signedIn = await signedInDirectory("stored-session");
  expect(await vercelToken({}, [missing, signedIn])).toBe("stored-session");
});

test("VERCEL_TOKEN wins over the signed-in CLI", async () => {
  const signedIn = await signedInDirectory("stored-session");
  expect(await vercelToken({ VERCEL_TOKEN: "ci-token" }, [signedIn])).toBe("ci-token");
});

test("without a token and without a signed-in CLI there is no Vercel token", async () => {
  expect(await vercelToken({ VERCEL_TOKEN: "" }, [join(tmpdir(), "relkit-no-such")])).toBe(
    undefined,
  );
});

test("a wrangler login session counts as signed in to Cloudflare", async () => {
  const calls: string[][] = [];
  const driver = cloudflareDriver(async (args) => {
    calls.push([...args]);
    return "You are logged in with an OAuth Token, associated with the email dev@example.com.";
  });
  expect(await driver.authenticated()).toBe(true);
  expect(calls).toEqual([["whoami"]]);
});

test("wrangler without a session or token is not signed in to Cloudflare", async () => {
  const signedOut = cloudflareDriver(
    async () => "You are not authenticated. Please run `wrangler login`.",
  );
  const failing = cloudflareDriver(async () => {
    throw new Error("wrangler exited with code 1");
  });
  expect(await signedOut.authenticated()).toBe(false);
  expect(await failing.authenticated()).toBe(false);
});
