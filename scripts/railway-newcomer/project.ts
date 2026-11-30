/**
 * Prepares the newcomer project the Railway deploy test ships: the `api` template created from the
 * packed candidate, Postgres jobs and events added with `relkit add`, a small probe service with a
 * scheduled job, an event and its consumer, and `relkit deploy init railway`. The candidate's
 * tarballs are vendored into the project, because Railway's builder cannot reach the local registry
 * the project was created from.
 */
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { Effect } from "effect";
import { preparePackedFixture } from "../dev-readiness/packed-fixture.js";
import { PROBE_FILES } from "./probe-sources.js";

/**
 * A deliberate break of the candidate, to prove that a failing run reports why and deletes its
 * project. `local-durable-state` puts events on the local filesystem provider, so the
 * project checks locally and the image refuses to start (`RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER`).
 * The break is on events: the local jobs provider has no schedules, which the probe's job needs.
 */
export type NewcomerBreak = "none" | "local-durable-state";

/**
 * Reads the break from `RELKIT_TEST_RAILWAY_BREAK`.
 * @param value - Raw value; empty or absent means no break.
 * @returns The break.
 */
export function newcomerBreak(value = process.env.RELKIT_TEST_RAILWAY_BREAK): NewcomerBreak {
  if (value === undefined || value === "" || value === "none") return "none";
  if (value === "local-durable-state") return value;
  throw new Error(`Unknown RELKIT_TEST_RAILWAY_BREAK "${value}": use none or local-durable-state.`);
}

/**
 * The `relkit add` commands that select the Postgres backend.
 * @param fault - Deliberate break.
 * @returns Arguments of each command; the break selects the local events provider.
 */
export function backendCommands(fault: NewcomerBreak): readonly (readonly string[])[] {
  // The probe's consumer names the `postgres` profile, so the break keeps that name.
  const events =
    fault === "local-durable-state"
      ? ["add", "events", "--provider", "local", "--profile", "postgres"]
      : ["add", "events", "--provider", "postgres"];
  return [["add", "jobs", "--provider", "postgres"], events];
}

/**
 * Checks that the configuration selects what the commands asked for.
 * @param config - Source of `relkit.config.ts`.
 * @param fault - Deliberate break.
 * @returns The problem, if any.
 */
export function backendSelectionProblem(config: string, fault: NewcomerBreak): string | undefined {
  if (!config.includes("postgresJob"))
    return "relkit add did not select the Postgres jobs provider.";
  if (fault === "local-durable-state")
    return config.includes("postgresEvent")
      ? "The local-durable-state break still selects the Postgres events provider."
      : undefined;
  return config.includes("postgresEvent")
    ? undefined
    : "relkit add did not select the Postgres events provider.";
}

/** A prepared project and how it was made. */
export interface NewcomerProject {
  readonly projectRoot: string;
  readonly temporary: string;
  readonly runtime: "bun" | "node";
}

/**
 * Runs a command in the project with inherited output.
 * @param command - Executable and arguments.
 * @param cwd - Working directory.
 * @param env - Extra environment.
 * @returns Standard output.
 */
export async function run(
  command: readonly string[],
  cwd: string,
  env: Record<string, string> = {},
): Promise<string> {
  const child = Bun.spawn([...command], {
    cwd,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "inherit",
  });
  const [code, output] = await Promise.all([child.exited, new Response(child.stdout).text()]);
  if (code !== 0) {
    // The command's own diagnostics (a `relkit check` finding, say) go to stdout, so keep its end.
    const tail = output.trimEnd().split("\n").slice(-40).join("\n");
    throw new Error(
      `${command.join(" ")} failed in ${cwd} (exit ${code})${tail ? `:\n${tail}` : ""}`,
    );
  }
  return output;
}

/**
 * Packs the checkout, creates the project and makes it deployable without the local registry.
 * @param repository - Framework checkout.
 * @param runtime - Server runtime of the image.
 * @param artifacts - Optional previously packed release directory.
 * @param fault - Deliberate break of the candidate; `none` for a real run.
 * @returns The prepared project.
 */
export async function prepareNewcomerProject(
  repository: string,
  runtime: "bun" | "node",
  artifacts?: string,
  fault: NewcomerBreak = "none",
): Promise<NewcomerProject> {
  return Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const fixture = yield* preparePackedFixture(repository, "examples", artifacts, "api");
        const registry = { BUN_CONFIG_REGISTRY: fixture.registry };
        const project = fixture.projectRoot;
        const relkit = join(project, "node_modules/.bin/relkit");
        yield* Effect.promise(async () => {
          // A newcomer selects the durable backend with the CLI, as the guide says.
          for (const command of backendCommands(fault))
            await run([relkit, ...command], project, registry);
          for (const [path, content] of Object.entries(PROBE_FILES)) {
            await mkdir(join(project, path, ".."), { recursive: true });
            await writeFile(join(project, path), content);
          }
          await assertPostgresSelected(project, fault);
          await includeEventRegistry(project);
          await vendorCandidate(project, fixture.artifacts);
          // Resolve the lockfile against the public registry: the local one's URLs would leak into
          // bun.lock, and the vendored tarballs plus overrides now supply every candidate package.
          await rm(join(project, "bun.lock"), { force: true });
          await rm(join(project, "node_modules"), { recursive: true, force: true });
          await run([process.execPath, "install"], project, publicRegistry());
          await run([relkit, "check"], project);
          await run([relkit, "deploy", "init", "railway", "--runtime", runtime], project);
        });
        return { projectRoot: project, temporary: fixture.temporary, runtime };
      }),
    ),
  );
}

/**
 * Confirms `relkit add` selected the Postgres providers the break asks for.
 * @param project - Project root.
 * @param fault - Deliberate break.
 * @returns Completion.
 */
async function assertPostgresSelected(project: string, fault: NewcomerBreak): Promise<void> {
  const problem = backendSelectionProblem(
    await readFile(join(project, "relkit.config.ts"), "utf8"),
    fault,
  );
  if (problem !== undefined) throw new Error(problem);
}

/**
 * Adds the generated event registry to the type-checked files, which event functions need; the
 * template lists only the route checks and the context registry.
 * @param project - Project root.
 * @returns Completion.
 */
async function includeEventRegistry(project: string): Promise<void> {
  const path = join(project, "tsconfig.json");
  const source = await readFile(path, "utf8");
  const context = '".relkit/generated/context-registry.d.ts"';
  if (source.includes("event-registry.d.ts")) return;
  if (!source.includes(context))
    throw new Error("tsconfig.json does not list the context registry.");
  await writeFile(
    path,
    source.replace(context, `${context}, ".relkit/generated/event-registry.d.ts"`),
  );
}

/** @returns An environment that resets any registry override to the public npm registry. */
function publicRegistry(): Record<string, string> {
  return {
    BUN_CONFIG_REGISTRY: "https://registry.npmjs.org",
    npm_config_registry: "https://registry.npmjs.org",
  };
}

/**
 * Copies every candidate tarball into `vendor/` and points the manifest at them, directly and
 * through `overrides`, so that the remote `bun install --frozen-lockfile` resolves the candidate.
 * @param project - Project root.
 * @param tarballs - Candidate package names and their packed tarballs.
 * @returns Completion.
 */
export async function vendorCandidate(
  project: string,
  tarballs: readonly { readonly name: string; readonly path: string }[],
): Promise<void> {
  await mkdir(join(project, "vendor"), { recursive: true });
  const specifiers = new Map<string, string>();
  for (const { name, path } of tarballs) {
    await copyFile(path, join(project, "vendor", basename(path)));
    specifiers.set(name, `file:./vendor/${basename(path)}`);
  }
  const manifestPath = join(project, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Record<
    string,
    Record<string, string> | string
  >;
  for (const section of ["dependencies", "devDependencies"] as const) {
    const entries = manifest[section];
    if (typeof entries !== "object") continue;
    for (const name of Object.keys(entries)) {
      const specifier = specifiers.get(name);
      if (specifier !== undefined) entries[name] = specifier;
    }
  }
  manifest.overrides = Object.fromEntries(specifiers);
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
