/**
 * Detects what `relkit docker` renders from: the one supported lockfile beside the project's
 * `package.json`, the runtime it defaults to, the package manager's own files and the pnpm
 * release. Reads files only; a project RelKit cannot build fails with a coded error.
 */
import { dirname, join } from "node:path";
import { Effect, Option, Schema } from "effect";
import type { RuntimeName } from "relkit/runtime";
import { fail } from "../main-support.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { PNPM_VERSION } from "./docker-files.js";
import { readProjectFile } from "./docker-project-files.js";
import type { DockerManager, DockerPlan } from "./docker.types.js";

/** Supported lockfiles, in the order an error names them. */
const LOCKFILES = [
  ["bun.lock", "bun"],
  ["package-lock.json", "npm"],
  ["pnpm-lock.yaml", "pnpm"],
] as const satisfies ReadonlyArray<readonly [DockerPlan["lockfile"], DockerManager]>;

/** Lockfiles RelKit recognizes but cannot build from. */
const UNSUPPORTED_LOCKFILES = ["yarn.lock", "bun.lockb"] as const;

/** Each manager's own files, copied before the install when the project has them. */
const MANAGER_FILES: Readonly<Record<DockerManager, readonly string[]>> = {
  bun: ["bunfig.toml", ".npmrc"],
  npm: [".npmrc"],
  pnpm: [".npmrc", "pnpm-workspace.yaml"],
};

/** The `packageManager` field of the project manifest. */
const ProjectManifest = Schema.fromJsonString(
  Schema.Struct({ packageManager: Schema.optional(Schema.Unknown) }),
);

/** Where a lockfile must be, named by every lockfile error. */
const SUPPORTED = `RelKit builds the image from bun.lock, package-lock.json or pnpm-lock.yaml, and the lockfile must be beside the project's package.json`;

/**
 * Detects the plan for one project.
 * @param root - Absolute project root.
 * @param runtime - Runtime the caller asked for, if any.
 * @returns The plan. Fails with `RELKIT_DOCKER_USAGE` without a `package.json`, and with
 * `RELKIT_DOCKER_LOCKFILE_REQUIRED` without exactly one supported lockfile beside it, or for
 * `--runtime bun` without `bun.lock`.
 */
export const detectDockerPlan = Effect.fn("Cli.docker.detect")(function* (
  root: string,
  runtime: RuntimeName | undefined,
) {
  const files = yield* CliFileSystem;
  const manifest = yield* readProjectFile(root, "package.json");
  if (Option.isNone(manifest))
    return yield* fail(
      "RELKIT_DOCKER_USAGE",
      `No package.json in ${root}. Run relkit docker in the application's folder or pass --project-root.`,
      2,
    );
  const present = yield* Effect.filter(LOCKFILES, ([name]) => files.exists(join(root, name)));
  if (present.length !== 1)
    return yield* lockfileFailure(
      root,
      present.map(([name]) => name),
    );
  const [lockfile, manager] = present[0]!;
  if (runtime === "bun" && manager !== "bun")
    return yield* fail(
      "RELKIT_DOCKER_LOCKFILE_REQUIRED",
      `--runtime bun needs bun.lock, and this project has ${lockfile}. Use --runtime node, or install with Bun so bun.lock exists.`,
    );
  const managerFiles = yield* Effect.filter(MANAGER_FILES[manager], (name) =>
    files.exists(join(root, name)),
  );
  return {
    runtime: runtime ?? (manager === "bun" ? "bun" : "node"),
    manager,
    lockfile,
    managerFiles,
    patches: yield* files.exists(join(root, "patches")),
    pnpmVersion: pnpmVersion(manifest.value),
  } satisfies DockerPlan;
});

/**
 * Explains why no single supported lockfile was found.
 * @param root - Absolute project root.
 * @param present - Supported lockfiles found beside `package.json`.
 * @returns A failed effect with `RELKIT_DOCKER_LOCKFILE_REQUIRED`.
 */
const lockfileFailure = Effect.fn("Cli.docker.lockfileFailure")(function* (
  root: string,
  present: readonly string[],
) {
  const files = yield* CliFileSystem;
  if (present.length > 1)
    return yield* fail(
      "RELKIT_DOCKER_LOCKFILE_REQUIRED",
      `${root} has more than one lockfile: ${present.join(", ")}. Keep the one of the package manager you use and delete the others.`,
    );
  const unsupported = yield* Effect.filter(UNSUPPORTED_LOCKFILES, (name) =>
    files.exists(join(root, name)),
  );
  if (unsupported.length > 0)
    return yield* fail(
      "RELKIT_DOCKER_LOCKFILE_REQUIRED",
      `${root} has ${unsupported.join(" and ")}, which relkit docker does not support. ${SUPPORTED}.`,
    );
  for (let directory = dirname(root); ; directory = dirname(directory)) {
    const found = yield* Effect.filter(
      [...LOCKFILES.map(([name]) => name), ...UNSUPPORTED_LOCKFILES],
      (name) => files.exists(join(directory, name)),
    );
    if (found.length > 0)
      return yield* fail(
        "RELKIT_DOCKER_LOCKFILE_REQUIRED",
        `${root} has no lockfile; ${join(directory, found[0]!)} is in a workspace root above it, which the image cannot build from. ${SUPPORTED}: install the application on its own so its folder has one.`,
      );
    if (dirname(directory) === directory) break;
  }
  return yield* fail(
    "RELKIT_DOCKER_LOCKFILE_REQUIRED",
    `${root} has no lockfile. ${SUPPORTED}: install dependencies first.`,
  );
});

/**
 * Reads the exact pnpm release from `packageManager`, such as `pnpm@10.18.3+sha512.…`.
 * @param manifest - `package.json` text.
 * @returns That release, or RelKit's pin when the field names no exact pnpm release.
 */
function pnpmVersion(manifest: string): string {
  const field = Schema.decodeUnknownOption(ProjectManifest)(manifest).pipe(
    Option.flatMap((value) => Option.fromNullishOr(value.packageManager)),
  );
  const match =
    Option.isSome(field) && typeof field.value === "string"
      ? /^pnpm@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\+.*)?$/u.exec(field.value)
      : null;
  return match?.[1] ?? PNPM_VERSION;
}
