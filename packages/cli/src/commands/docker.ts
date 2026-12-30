/**
 * Runs `relkit docker`: detects the project's lockfile, renders the `Dockerfile` and
 * `.dockerignore`, and writes them. A file that differs stops the command before anything is
 * written, unless `--force`; identical files are left alone. The files are the user's afterwards.
 * It then writes the development services of the application's stores (docker-compose.ts).
 */
import { resolve } from "node:path";
import { Effect, Option, Ref } from "effect";
import type { RuntimeName } from "relkit/runtime";
import { cliValidation } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { CLI_EXIT_CODES, fail, type CliCommandContext } from "../main-support.js";
import { writeDevelopmentServices } from "./docker-compose.js";
import { dockerFiles } from "./docker-files.js";
import {
  NOTHING_WRITTEN,
  partialRun,
  projectFileWriter,
  readProjectFile,
} from "./docker-project-files.js";
import { detectDockerPlan } from "./docker-project.js";
import type { DockerComposeResult, DockerFileReport, DockerInvocation } from "./docker.types.js";

/**
 * Writes the Docker files for one project and reports each file's status.
 * @param args - Normalized `--project-root`, `--runtime` and `--force` from the parser.
 * @param context - Invocation context supplying the working directory and reporter.
 * @returns The success exit code. Fails with `RELKIT_DOCKER_FILE_CONFLICT` when a file differs
 * without `--force`, and with the lockfile errors of `detectDockerPlan`. A failure while writing says
 * which files were written. Requires CliFileSystem.
 */
export const runDockerEffect = Effect.fn("Cli.docker")(
  function* (args: readonly string[], context: CliCommandContext) {
    const invocation = yield* cliValidation(() =>
      dockerInvocation(args, context.cwd ?? process.cwd()),
    );
    const plan = yield* detectDockerPlan(invocation.projectRoot, invocation.runtime);
    const rendered = dockerFiles(plan);
    const existing = yield* Effect.forEach(rendered, (file) =>
      readProjectFile(invocation.projectRoot, file.path),
    );
    const conflicts = rendered.filter((file, index) => {
      const before = existing[index]!;
      return Option.isSome(before) && before.value !== file.content;
    });
    if (conflicts.length > 0 && !invocation.force)
      return yield* fail(
        "RELKIT_DOCKER_FILE_CONFLICT",
        `These files exist with different content: ${conflicts.map((file) => file.path).join(", ")}. Nothing was written. Review them, then rerun with --force to replace them.`,
      );

    const written = yield* Ref.make(NOTHING_WRITTEN);
    const write = projectFileWriter(invocation.projectRoot, written);
    const report: DockerFileReport[] = [];
    const services: DockerComposeResult = yield* Effect.gen(function* () {
      for (const [index, file] of rendered.entries()) {
        const before = existing[index]!;
        if (Option.isSome(before) && before.value === file.content) {
          report.push({ path: file.path, status: "unchanged" });
          continue;
        }
        yield* write(file.path, file.content);
        report.push({ path: file.path, status: Option.isSome(before) ? "replaced" : "created" });
      }

      return yield* writeDevelopmentServices(invocation.projectRoot, write);
    }).pipe(
      Effect.catch((error) =>
        Effect.flatMap(Ref.get(written), (done) => Effect.fail(partialRun(error, done))),
      ),
    );
    const value = {
      ok: true,
      runtime: plan.runtime,
      packageManager: plan.manager,
      lockfile: plan.lockfile,
      files: [...report, ...services.files],
      ...(services.missing === undefined ? {} : { missing: services.missing }),
    };
    yield* Effect.sync(() => context.reporter.output(value, human(value)));
    return CLI_EXIT_CODES.success;
  },
  (effect) => observeCli("docker.run", effect),
);

/**
 * Parses normalized parser output.
 * @param args - Flag/value pairs and the bare `--force` from cli-command-docker.ts.
 * @param cwd - Directory a relative `--project-root` is resolved against.
 * @returns The invocation with an absolute project root.
 */
function dockerInvocation(args: readonly string[], cwd: string): DockerInvocation {
  let projectRoot = ".";
  let runtime: RuntimeName | undefined;
  let force = false;
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index];
    if (name === "--force") {
      force = true;
      continue;
    }
    const value = args[index + 1];
    index += 1;
    if (name === "--project-root" && value !== undefined) projectRoot = value;
    else if (name === "--runtime" && (value === "bun" || value === "node")) runtime = value;
    else throw fail("RELKIT_DOCKER_USAGE", `relkit docker does not take ${name}.`, 2);
  }
  return {
    projectRoot: resolve(cwd, projectRoot),
    force,
    ...(runtime === undefined ? {} : { runtime }),
  };
}

/**
 * Renders the terminal report.
 * @param value - Machine-readable result.
 * @returns Lines naming each file's status, what a kept `compose.yaml` lacks, and the next commands.
 */
function human(
  value: {
    readonly runtime: RuntimeName;
    readonly lockfile: string;
  } & DockerComposeResult,
): string {
  const services = value.files.some((file) => file.path === "compose.yaml");
  return [
    `Docker files for the ${value.runtime} runtime, installed from ${value.lockfile}:`,
    ...value.files.map((file) => `  ${file.status.padEnd(9)} ${file.path}`),
    ...(value.missing === undefined
      ? []
      : [
          "compose.yaml differs from the generated file, so it was left as it is. Add under services:",
          value.missing.services.trimEnd(),
          "and to .env.local, with the ports you publish:",
          ...value.missing.variables.map((line) => `  ${line}`),
        ]),
    "Next:",
    ...(services ? ["  docker compose up -d", "  relkit dev"] : []),
    "  docker build -t my-app .",
    "  docker run --rm -p 3000:3000 my-app",
  ].join("\n");
}
