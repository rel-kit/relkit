/**
 * The worker of `relkit auth generate`, `relkit add auth <plugin>`, `relkit remove auth <plugin>`
 * and the stale check of `relkit check` and `relkit dev`. It runs in the application's root with
 * its environment and writes one secret-safe result to the file the CLI staged. A failure keeps its
 * code, its exit and its cause; any other error is `RELKIT_AUTH_CONFIG`.
 */
import { open } from "node:fs/promises";
import { join } from "node:path";
import { isMainModule } from "../compiler/discovery/evaluator-child-framing.js";
import { connectionSecrets, workerError } from "../database/worker-failure.js";
import { resultDirectory } from "../database/worker-result.js";
import { authUsage } from "./auth-application.js";
import { authFailure } from "./auth-failure.js";
import type { AuthResponse } from "./auth.schemas.js";
import { runAuth, type AuthArgs } from "./auth-run.js";

/**
 * Reads the forwarded arguments: `<action> [plugin] [--database <service>]`.
 * @param args - The arguments.
 * @returns The parsed arguments.
 */
function parse(args: readonly string[]): AuthArgs {
  const [action, ...rest] = args;
  if (action !== "generate" && action !== "add" && action !== "remove" && action !== "check")
    throw authUsage(
      "Expected relkit auth generate, relkit add auth <plugin> or relkit remove auth <plugin>.",
    );
  const at = rest.indexOf("--database");
  const database = at === -1 ? undefined : rest[at + 1];
  const plugin = rest.find(
    (value, index) => !value.startsWith("--") && rest[index - 1] !== "--database",
  );
  if ((action === "add" || action === "remove") && plugin === undefined)
    throw authUsage(`Name the plugin: relkit ${action} auth <plugin>, such as organization.`);
  return {
    action,
    ...(plugin === undefined ? {} : { plugin }),
    ...(database === undefined ? {} : { database }),
  };
}

/** Runs the action, and turns whatever it threw into the result of a failed run. */
async function respond(argv: readonly string[]): Promise<AuthResponse> {
  const secrets: string[] = [];
  try {
    return await runAuth(process.cwd(), parse(argv), (url) =>
      secrets.push(...connectionSecrets(url)),
    );
  } catch (error) {
    return workerError(authFailure(error), secrets);
  }
}

if (import.meta.main ?? isMainModule(import.meta.url)) {
  const directory = await resultDirectory(process.argv[2]);
  const output = await open(join(directory, "result.json"), "wx", 0o600);
  try {
    const result = await respond(process.argv.slice(3));
    await output.writeFile(JSON.stringify(result));
    process.exitCode = result.ok ? 0 : result.exitCode;
  } finally {
    await output.close();
  }
}
