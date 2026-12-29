/** Finds uncommitted changes in the files a migration writes, without changing the repository. */
import { Effect } from "effect";
import { cliOriginalError, type CliFailureError } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";
import { CliProcess } from "../services/process.service.js";

/** Git ends with 128 for every fatal error, so only its words tell a folder outside a repository. */
const NOT_A_REPOSITORY = /not a git repository/iu;

/**
 * Finds the first tracked file with an uncommitted change.
 * @param root - Project root.
 * @param paths - Files the migration writes, project-relative.
 * @param code - The code to fail with when Git cannot say.
 * @returns The file as Git names it, or undefined outside Git or when every file is clean.
 */
export const uncommittedFile = Effect.fn("Migration.guard.git")(function* (
  root: string,
  paths: readonly string[],
  code: string,
) {
  const repository = yield* git(root, ["rev-parse", "--show-prefix"], code);
  if (repository.exitCode !== 0 && NOT_A_REPOSITORY.test(repository.stderr)) {
    return undefined;
  } else if (repository.exitCode !== 0) {
    return yield* Effect.fail(unavailable(code, repository.stderr));
  }

  const written = new Set(paths.map((path) => repository.stdout.trim() + path));
  for (const flags of [[], ["--cached"]]) {
    const diff = yield* git(root, ["diff", ...flags, "--name-only", "-z"], code);
    if (diff.exitCode !== 0) {
      return yield* Effect.fail(unavailable(code, diff.stderr));
    }

    const changed = diff.stdout.split("\0").find((path) => written.has(path));
    if (changed !== undefined) {
      return changed;
    }
  }

  return undefined;
});

function git(root: string, args: readonly string[], code: string) {
  return Effect.gen(function* () {
    return yield* (yield* CliProcess).run({
      command: "git",
      args,
      cwd: root,
      environment: { ...process.env, LC_ALL: "C" },
    });
  }).pipe(
    Effect.mapError((error) =>
      failWith({
        code,
        message: "Git could not be run, so uncommitted changes could not be checked.",
        causes: [recordOf(cliOriginalError(error), code)],
      }),
    ),
  );
}

function unavailable(code: string, stderr: string): CliFailureError {
  return failWith({
    code,
    message: "Git could not list the uncommitted changes.",
    ...(stderr.trim() === "" ? {} : { output: { source: "git", text: stderr } }),
  });
}
