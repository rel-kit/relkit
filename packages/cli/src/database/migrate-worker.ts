/**
 * The worker of `relkit db migrate create | up | down | status`. It runs in the application's
 * root with its environment, and writes one secret-safe result to the file the CLI staged. A failure
 * keeps its code, its exit and its cause; any other error is `RELKIT_DB_MIGRATE_FAILED`.
 */
import { open } from "node:fs/promises";
import { join } from "node:path";
import { CliFailureError } from "../cli-errors.js";
import { isMainModule } from "../compiler/discovery/evaluator-child-framing.js";
import { notStarted } from "./migrate-failure.js";
import { runMigrations, type MigrateArgs } from "./migrate-run.js";
import type { MigrateResponse } from "./migrate.schemas.js";
import { usage } from "./migrate-application.js";
import { connectionSecrets, workerError } from "./worker-failure.js";
import { resultDirectory } from "./worker-result.js";

/**
 * Reads the arguments the CLI forwarded.
 * @param args - `<action> [--flag [value]]...`.
 * @returns The subcommand and its flags.
 */
function parse(args: readonly string[]): MigrateArgs {
  const [action, ...rest] = args;
  if (action !== "create" && action !== "up" && action !== "down" && action !== "status")
    throw usage("Expected relkit db migrate create | up | down | status.");
  const flags = new Map<string, string | true>();
  for (let index = 0; index < rest.length; index += 1) {
    const flag = rest[index]!.replace(/^--/, "");
    const value = rest[index + 1];
    if (["initial", "check", "adopt-tables"].includes(flag)) flags.set(flag, true);
    else if (value !== undefined) (flags.set(flag, value), (index += 1));
  }
  return { action, flags };
}

/** Runs the subcommand, and turns whatever it threw into the result of a failed run. */
async function respond(argv: readonly string[]): Promise<MigrateResponse> {
  const secrets: string[] = [];
  let args: MigrateArgs | undefined;
  try {
    args = parse(argv);

    return await runMigrations(process.cwd(), args, {
      opening: (url) => secrets.push(...connectionSecrets(url)),
      allowsMemory: false,
    });
  } catch (error) {
    return workerError(
      error instanceof CliFailureError ? error : notStarted(args?.action ?? "status", error),
      secrets,
    );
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
