/**
 * The worker of `relkit auth generate`, `relkit add auth <plugin>`, `relkit remove auth <plugin>`
 * and the stale check of `relkit check` and `relkit dev`. It runs in the application's root with
 * its environment and writes one secret-safe result to the file the CLI staged. Expected failures
 * carry their code and exit; anything else is `RELKIT_AUTH_CONFIG` with no stack.
 */
import { open } from "node:fs/promises";
import { join } from "node:path";
import { isMainModule } from "../compiler/discovery/evaluator-child-framing.js";
import { resultDirectory } from "../database/worker-result.js";
import { MigrateFailure } from "../database/migrate.schemas.js";
import { AuthCommandFailure, type AuthResponse } from "./auth.schemas.js";
import { runAuth, type AuthArgs } from "./auth-run.js";

/**
 * Reads the forwarded arguments: `<action> [plugin] [--database <service>]`.
 * @param args - The arguments.
 * @returns The parsed arguments.
 */
function parse(args: readonly string[]): AuthArgs {
  const [action, ...rest] = args;
  if (action !== "generate" && action !== "add" && action !== "remove" && action !== "check")
    throw new AuthCommandFailure({
      code: "RELKIT_AUTH_CONFIG",
      exitCode: 2,
      message:
        "Expected relkit auth generate, relkit add auth <plugin> or relkit remove auth <plugin>.",
    });
  const at = rest.indexOf("--database");
  const database = at === -1 ? undefined : rest[at + 1];
  const plugin = rest.find(
    (value, index) => !value.startsWith("--") && rest[index - 1] !== "--database",
  );
  if ((action === "add" || action === "remove") && plugin === undefined)
    throw new AuthCommandFailure({
      code: "RELKIT_AUTH_CONFIG",
      exitCode: 2,
      message: `Name the plugin: relkit ${action} auth <plugin>, such as organization.`,
    });
  return {
    action,
    ...(plugin === undefined ? {} : { plugin }),
    ...(database === undefined ? {} : { database }),
  };
}

if (import.meta.main ?? isMainModule(import.meta.url)) {
  const directory = await resultDirectory(process.argv[2]);
  const output = await open(join(directory, "result.json"), "wx", 0o600);
  try {
    let result: AuthResponse;
    try {
      result = await runAuth(process.cwd(), parse(process.argv.slice(3)));
    } catch (error) {
      result =
        error instanceof AuthCommandFailure || error instanceof MigrateFailure
          ? {
              ok: false,
              code: error.code as never,
              message: error.message,
              exitCode: error.exitCode,
            }
          : {
              ok: false,
              code: "RELKIT_AUTH_CONFIG",
              message: `The auth command failed: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`,
              exitCode: 2,
            };
    }
    await output.writeFile(JSON.stringify(result));
    process.exitCode = result.ok ? 0 : result.exitCode;
  } finally {
    await output.close();
  }
}
