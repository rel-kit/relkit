/**
 * Prepares the Core application (`tests/core-app`) for `scripts/runtime-http-suite.ts --app core`:
 * starts the services its providers need in Docker, migrates its database and builds it, all with
 * the CLI running on the runtime under test, and runs its feature tests on that runtime.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { LocalServiceRecipe } from "relkit/local-service";
import {
  freePort,
  run,
  runtimeVersion,
  startServer,
  type SuiteTarget,
} from "./runtime-http-server.js";

const root = resolve(import.meta.dir, "..");
const REDIS =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";
const POSTGRES =
  "postgres:16-alpine@sha256:cf78e76683b9ca8c5733cbbdce6c9262b45b6767934dd0a95e671f9a0fc20685";

/** Project root of the Core application. */
const CORE_APP = join(root, "tests/core-app");

/** The recipe of the S3 package that starts and initializes MinIO. */
type S3Recipe = LocalServiceRecipe<"s3"> & {
  readonly initialize: (context: unknown) => Promise<void>;
};

/** The services and environment of one Core application run. */
interface CoreAppRun {
  readonly env: Readonly<Record<string, string>>;
  /** File the server's output is copied to, which the telemetry test reads. */
  readonly log: string;
  readonly close: () => Promise<void>;
}

/**
 * Starts Redis, Postgres and an S3 server and describes the application's environment.
 * @param port - Port the application will listen on.
 * @returns The run, whose `close` stops the containers.
 */
async function prepareCoreApp(port: number): Promise<CoreAppRun> {
  const directory = await mkdtemp(join(tmpdir(), "relkit-core-app-"));
  const containers: string[] = [];
  const close = async () => {
    if (containers.length > 0) docker(["rm", "--force", "--volumes", ...containers]);
    await rm(directory, { recursive: true, force: true });
  };
  // The application declares the S3 package, so its recipe is loaded from there.
  const { localRecipe } = (await import(Bun.resolveSync("@relkit/s3/local-recipe", CORE_APP))) as {
    readonly localRecipe: S3Recipe;
  };
  const start = (image: string, containerPort: number, extra: readonly string[] = []) => {
    const [options, command] = splitCommand(extra);
    const id = docker([
      ...["run", "--detach", "--publish", `127.0.0.1::${containerPort}`, ...options],
      ...[image, ...command],
    ]);
    containers.push(id);
    return Number(
      docker(["port", id, `${containerPort}/tcp`])
        .split("\n")[0]!
        .split(":")
        .at(-1),
    );
  };
  try {
    const redis = start(REDIS, 6379);
    const postgres = start(POSTGRES, 5432, ["--env", "POSTGRES_PASSWORD=relkit"]);
    const secrets = { accessKeyId: "relkit-core-app", secretAccessKey: crypto.randomUUID() };
    const s3 = start(localRecipe.image, 9000, [
      ...["--env", `MINIO_ROOT_USER=${secrets.accessKeyId}`],
      ...["--env", `MINIO_ROOT_PASSWORD=${secrets.secretAccessKey}`],
      ...["--", ...localRecipe.command],
    ]);
    const bucket = { ports: { api: s3, console: s3 }, secrets };
    await untilReady(`http://127.0.0.1:${s3}/minio/health/ready`);
    await localRecipe.initialize(bucket);
    const storage = localRecipe.outputs(bucket);
    const database = containers[1]!;
    await until("Postgres", () =>
      // The image starts a first server on a socket only; TCP answers once the real one runs.
      succeeds(["exec", database, "pg_isready", "--host", "127.0.0.1", "--username", "postgres"]),
    );
    return {
      log: join(directory, "server.log"),
      close,
      env: {
        DATABASE_PATH: join(directory, "core-app.sqlite"),
        BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
        BETTER_AUTH_URL: `http://127.0.0.1:${port}`,
        CORE_GREETING: "Welcome",
        RELKIT_INTERNAL_ENDPOINT_TOKEN: crypto.randomUUID(),
        CORE_REDIS_URL: `redis://127.0.0.1:${redis}`,
        CORE_POSTGRES_URL: `postgres://postgres:relkit@127.0.0.1:${postgres}/postgres`,
        CORE_S3_ENDPOINT: String(storage.endpoint),
        CORE_S3_BUCKET: String(storage.bucketName),
        CORE_S3_REGION: String(storage.region),
        CORE_S3_ACCESS_KEY_ID: secrets.accessKeyId,
        CORE_S3_SECRET_ACCESS_KEY: secrets.secretAccessKey,
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * The commands that migrate and build the application and test it on one runtime. Its services
 * start fresh in Docker for each run; a run also removes what earlier runs left in `.relkit/state`.
 * @param runtime - Runtime under test. @param executable - Its executable.
 * @param tests - Feature tests to run; all of them when empty.
 * @returns Commands in order, the last being the tests.
 */
function coreAppCommands(
  runtime: "bun" | "node",
  executable: string,
  tests: readonly string[],
): { readonly prepare: readonly (readonly string[])[]; readonly test: readonly string[] } {
  const cli = [executable, join(root, "packages/cli/dist/bin.js")];
  const vitest =
    runtime === "bun"
      ? [executable, "x", "--bun", "vitest"]
      : [executable, join(root, "node_modules/vitest/vitest.mjs")];
  const files = tests.length === 0 ? [join(CORE_APP, "tests")] : tests;
  return {
    prepare: [
      [...cli, "db", "migrate"],
      [...cli, "build", "--runtime", runtime],
    ],
    test: [
      ...vitest,
      "run",
      "--maxWorkers=1",
      "--no-file-parallelism",
      "--testTimeout=60000",
      "--root",
      root,
      ...files,
    ],
  };
}

/** Removes what earlier runs left in the application's `.relkit/state`. */
async function resetCoreApp(): Promise<void> {
  await rm(join(CORE_APP, ".relkit/state"), { recursive: true, force: true });
}

/**
 * Builds and serves the Core application on the runtime and runs its feature tests there.
 * @param suite - Runtime and executable.
 * @param tests - Comma-separated feature tests; all of them when undefined.
 */
export async function runCoreApp(suite: SuiteTarget, tests: string | undefined): Promise<void> {
  if (suite.runtime === "workers") throw new Error("--app core runs on bun and node");
  const port = freePort();
  const core = await prepareCoreApp(port);
  const commands = coreAppCommands(
    suite.runtime,
    suite.executable,
    (tests ?? "")
      .split(",")
      .filter((name) => name !== "")
      .map((name) => join(CORE_APP, `tests/${name}.test.ts`)),
  );
  try {
    await resetCoreApp();
    for (const command of commands.prepare) await run(command, CORE_APP, core.env);
    if (process.argv.includes("--tools")) {
      // The tools start their own processes on the runtime, against the services prepared above.
      for (const tool of ["imports", "test-application", "create", "relkit-mcp"])
        await run([suite.executable, join(CORE_APP, `tools/${tool}.mjs`)], CORE_APP, core.env);
      return;
    }
    try {
      const server = await startServer(suite, CORE_APP, port, core.env, core.log);
      try {
        if (process.argv.includes("--serve")) {
          console.log(
            `Serving the Core application on ${core.env.BETTER_AUTH_URL}; stop with Ctrl+C`,
          );
          await new Promise((resolve) => process.once("SIGINT", resolve));
          return;
        }
        await run(commands.test, root, {
          RELKIT_TEST_SERVER_URL: `http://127.0.0.1:${port}`,
          RELKIT_TEST_SERVER_LOG: core.log,
          RELKIT_INTERNAL_ENDPOINT_TOKEN: core.env.RELKIT_INTERNAL_ENDPOINT_TOKEN ?? "",
        });
      } finally {
        server.kill("SIGTERM");
        await server.exited;
      }
    } catch (error) {
      for (const file of [core.log, `${core.log}.stderr`])
        console.error(
          (await Bun.file(file).text())
            .split("\n")
            .slice(-60)
            .map((line) => line.slice(0, 500))
            .join("\n"),
        );
      throw error;
    }
  } finally {
    await core.close();
  }
  const version = await runtimeVersion(suite.executable);
  console.log(`Core application tests passed on ${suite.runtime} ${version}`);
}

/** Splits docker options from the container command behind `--`. */
function splitCommand(args: readonly string[]): [readonly string[], readonly string[]] {
  const at = args.indexOf("--");
  return at < 0 ? [args, []] : [args.slice(0, at), args.slice(at + 1)];
}

function docker(args: readonly string[]): string {
  const result = Bun.spawnSync(["docker", ...args], { stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`docker ${args[0]}: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}

function succeeds(args: readonly string[]): boolean {
  return Bun.spawnSync(["docker", ...args], { stdout: "ignore", stderr: "ignore" }).exitCode === 0;
}

async function untilReady(url: string): Promise<void> {
  await until(url, () =>
    fetch(url).then(
      (response) => response.ok,
      () => false,
    ),
  );
}

async function until(name: string, ready: () => boolean | Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (await ready()) return;
    await Bun.sleep(250);
  }
  throw new Error(`${name} was not ready within 60 seconds.`);
}
