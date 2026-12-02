/**
 * Runtime HTTP suite: packs this checkout, creates the `api` template from a local registry,
 * builds it with `relkit build --runtime <runtime>`, starts the production server on the given
 * executable and runs the template's own HTTP tests against it through `RELKIT_TEST_SERVER_URL`.
 * The pull-request runtime matrix runs it once per Tier 1 runtime; the nightly matrix also runs
 * it on Workers, where the bundle is served by workerd through a pinned `wrangler dev`.
 *
 * `--app core` serves the Core application (`tests/core-app`) of this checkout instead: one test
 * file per Core runtime feature runs against its production build (`scripts/runtime-core-app.ts`).
 * `--tests events,jobs` runs only those feature tests; `--serve` serves the build and runs
 * none, and `--tools` runs the checks of the client, the testing package and `relkit mcp` instead.
 *
 *   bun scripts/runtime-http-suite.ts --runtime node [--executable /path/to/node]
 *     [--artifacts <packed release directory>] [--project <installed api project>]
 *   bun scripts/runtime-http-suite.ts --runtime workers
 *   bun scripts/runtime-http-suite.ts --app core --runtime bun [--tests <names>]
 */
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { Effect } from "effect";
import { preparePackedFixture } from "./dev-readiness/packed-fixture.js";
import { runCoreApp } from "./runtime-core-app.js";
import {
  freePort,
  run,
  RUNTIME_SUITE_WRANGLER,
  runtimeVersion,
  startServer,
  type SuiteTarget,
} from "./runtime-http-server.js";

const root = resolve(import.meta.dir, "..");

/** Parsed command line. */
interface SuiteOptions extends SuiteTarget {
  readonly artifacts: string | undefined;
  readonly project: string | undefined;
}

/**
 * Reads one `--name value` option.
 * @param name - Option name without dashes.
 * @returns The value, or undefined when absent.
 */
function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`--${name} needs a value`);
  return value;
}

/** @returns Validated options. */
function options(): SuiteOptions {
  const runtime = option("runtime");
  if (runtime !== "bun" && runtime !== "node" && runtime !== "workers")
    throw new Error("--runtime must be bun, node or workers");
  const artifacts = option("artifacts");
  const project = option("project");
  return {
    runtime,
    executable: option("executable") ?? runtime,
    artifacts: artifacts === undefined ? undefined : resolve(artifacts),
    project: project === undefined ? undefined : resolve(project),
  };
}

async function main(): Promise<void> {
  const suite = options();
  if (option("app") === "core") return runCoreApp(suite, option("tests"));
  let temporary: string | undefined;
  let project = suite.project;
  if (project === undefined) {
    const fixture = await Effect.runPromise(
      Effect.scoped(preparePackedFixture(root, "examples", suite.artifacts, "api")),
    );
    temporary = fixture.temporary;
    project = fixture.projectRoot;
  }
  await run(
    [process.execPath, "x", "--no-install", "relkit", "build", "--runtime", suite.runtime],
    project,
  );
  const port = freePort();
  const server = await startServer(suite, project, port);
  try {
    await run([process.execPath, "test", "tests/integration"], project, {
      RELKIT_TEST_SERVER_URL: `http://127.0.0.1:${port}`,
    });
  } finally {
    server.kill("SIGTERM");
    await server.exited;
  }
  const version =
    suite.runtime === "workers"
      ? `workerd (${RUNTIME_SUITE_WRANGLER})`
      : await runtimeVersion(suite.executable);
  console.log(
    `api template HTTP suite passed against the production server on ${suite.runtime} ${version}`,
  );
  if (temporary !== undefined) await rm(temporary, { recursive: true, force: true });
}

if (import.meta.main) await main();
