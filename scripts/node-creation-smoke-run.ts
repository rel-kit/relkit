/**
 * Node creation smoke, run with Node and no Bun: serves the prepared candidate from a local
 * registry, creates a project with `npx create-relkit` (npm) or `pnpm dlx create-relkit` (pnpm),
 * then exercises the commands a project uses, each as a named step: the project's own tests,
 * `relkit add database`,
 * `db:generate` and `db:migrate` reading `.env`, `check`, the diagnostic for a Bun-only import,
 * `start` before a build, `dev` reading the database and stopping on SIGINT, and the Inspector.
 * The prepare step of `node-creation-smoke.ts` bundles this file to `smoke.mjs` next to the
 * registry it serves.
 *
 *   node smoke.mjs --package-manager npm|pnpm [--template minimal] [--require-no-bun] [--keep]
 *                  [--postgres <admin-url>] [--functional --report <file>]
 *
 * `--functional` runs the steps every template supports without an outside service instead, and
 * writes which of them passed, failed or did not run to the `--report` file.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertCandidateInstalled, type Candidate } from "./node-creation-candidate.js";
import {
  addDatabase,
  bunImportIsDiagnosed,
  checkPasses,
  migrateFromDotenv,
  startWithoutBuildFails,
  testsPass,
  type DatabaseSetup,
} from "./node-creation-commands.js";
import { devReadsDatabase } from "./node-creation-dev.js";
import {
  FunctionalSteps,
  functionalSteps,
  runFunctional,
  writeReport,
} from "./node-creation-functional.js";
import { inspectorListens } from "./node-creation-inspector.js";
import { flag, option, runCaptured } from "./node-creation-process.js";
import { postgresLeg } from "./node-creation-postgres.js";
import { startPreparedRegistry, type PreparedRegistryIndex } from "./node-creation-registry.js";
import { step, summarize, type Project, type StepResult } from "./node-creation-steps.js";

const SQLITE: DatabaseSetup = {
  driver: "sqlite",
  // The scaffolded sqlite() entry pins its path, so the commands need no variable.
  dotenv: "",
  file: ".relkit/state/app.sqlite",
};

/**
 * Creates a project with `npx create-relkit` or `pnpm dlx create-relkit`.
 * @param candidate - The prepared candidate.
 * @param manager - Package manager creating and installing the project.
 * @param env - Environment of every command.
 * @param parent - Directory the project is created in.
 * @param name - Project directory name.
 * @param results - Step collector.
 * @returns The project.
 */
async function createProject(
  candidate: Candidate,
  manager: "npm" | "pnpm",
  env: NodeJS.ProcessEnv,
  parent: string,
  name: string,
  results: StepResult[],
): Promise<Project> {
  const version = candidate.index.packages.find((entry) => entry.manifest.name === "create-relkit")
    ?.manifest.version;
  if (version === undefined) throw new Error("The prepared registry has no create-relkit.");
  const project: Project = { manager, directory: join(parent, name), env };
  await step(results, `create ${name} with ${manager === "npm" ? "npx" : "pnpm dlx"}`, async () => {
    const create = [
      `create-relkit@${version}`,
      name,
      "--template",
      option("template") ?? "minimal",
      "--no-git",
    ];
    const command = manager === "npm" ? ["npx", "--yes", ...create] : ["pnpm", "dlx", ...create];
    const finished = await runCaptured(command, parent, env);
    if (finished.code !== 0) throw new Error(`${command.join(" ")} exited with ${finished.code}`);
    const lockfile = manager === "npm" ? "package-lock.json" : "pnpm-lock.yaml";
    if (!existsSync(join(project.directory, lockfile)))
      throw new Error(`The project was not installed with ${manager} (no ${lockfile}).`);
    await assertCandidateInstalled(candidate, project, ["relkit", "@relkit/cli"]);
  });
  return project;
}

async function main(): Promise<void> {
  const manager = option("package-manager");
  if (manager !== "npm" && manager !== "pnpm") throw new Error("--package-manager npm|pnpm");
  if (flag("require-no-bun") && spawnSync("bun", ["--version"]).error === undefined)
    throw new Error("bun is on PATH; this smoke must run without Bun.");
  const directory = dirname(fileURLToPath(import.meta.url));
  const index = JSON.parse(
    await readFile(join(directory, "index.json"), "utf8"),
  ) as PreparedRegistryIndex;
  const registry = await startPreparedRegistry(directory);
  const candidate: Candidate = { directory, index, registryUrl: registry.url };
  const temporary = await mkdtemp(join(tmpdir(), `relkit-node-${manager}-`));
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CI: "1",
    NO_COLOR: "1",
    npm_config_registry: registry.url,
    npm_config_cache: join(temporary, "npm-cache"),
    // Fresh caches: the candidate shares its version with the published release.
    npm_config_store_dir: join(temporary, "pnpm-store"),
    npm_config_cache_dir: join(temporary, "pnpm-cache"),
    npm_config_update_notifier: "false",
  };
  // pnpm 11 reads `pnpm_config_*`; earlier releases read `npm_config_*`.
  for (const name of ["registry", "store_dir", "cache_dir"])
    env[`pnpm_config_${name}`] = env[`npm_config_${name}`];
  // The connection lives only in `.env`, never in the process environment.
  for (const name of ["npm_config_user_agent", "FORCE_COLOR", "DATABASE_PATH", "DATABASE_URL"])
    delete env[name];
  const results: StepResult[] = [];
  const runtime = `Node ${process.version}`;
  const functional = flag("functional") ? new FunctionalSteps() : undefined;
  const reportPath = option("report");
  if (functional !== undefined && reportPath === undefined)
    throw new Error("--functional needs --report <file>.");
  try {
    if (functional !== undefined) {
      await runFunctional(
        functional,
        () => createProject(candidate, manager, env, temporary, "smoke-app", results),
        (project) => functionalSteps(project, results, functional),
      );
      console.log(`\nSteps on ${runtime} with ${manager}:\n${summarize(results)}`);
      return;
    }
    const project = await createProject(candidate, manager, env, temporary, "smoke-app", results);
    await testsPass(project, results);
    await addDatabase(candidate, project, results, SQLITE);
    await migrateFromDotenv(project, results, SQLITE);
    await checkPasses(project, results);
    await bunImportIsDiagnosed(project, results);
    await startWithoutBuildFails(project, results);
    await devReadsDatabase(project, results, runtime);
    await inspectorListens(candidate, project, results);
    const admin = option("postgres");
    if (admin !== undefined) {
      const second = await createProject(
        candidate,
        manager,
        env,
        temporary,
        "smoke-pg-app",
        results,
      );
      await postgresLeg(candidate, second, results, admin, runtime);
    }
    console.log(
      `\nAll ${results.length} steps passed on ${runtime} with ${manager}:\n${summarize(results)}`,
    );
  } catch (cause) {
    console.error(`\nSteps before the failure:\n${summarize(results)}`);
    throw cause;
  } finally {
    // A failure to write the report is logged, so it never hides the smoke's own error or skips
    // the cleanup below; the missing report then leaves this run out of the table.
    if (functional !== undefined && reportPath !== undefined)
      await report(candidate, manager, functional, reportPath).catch((cause: unknown) => {
        console.error(`Writing the report failed: ${String(cause)}`);
        process.exitCode = 1;
      });
    await registry.close();
    if (!flag("keep")) await rm(temporary, { recursive: true, force: true });
    else console.log(`kept ${temporary}`);
  }
}

/**
 * Writes the functional report to the `--report` file.
 * @param candidate - The prepared candidate.
 * @param manager - Package manager of the run.
 * @param functional - Outcomes of the functional steps.
 * @param path - Report file.
 */
async function report(
  candidate: Candidate,
  manager: "npm" | "pnpm",
  functional: FunctionalSteps,
  path: string,
): Promise<void> {
  const release = candidate.index.packages.find((entry) => entry.manifest.name === "create-relkit")
    ?.manifest.version;
  const steps = functional.list();
  const template = option("template") ?? "minimal";
  // Written by the pack job (`create-capability-node.ts digests`) beside the registry.
  const digests = (await readFile(join(candidate.directory, "template-digests.json"), "utf8")
    .then(JSON.parse)
    .catch(() => ({}))) as Record<string, string>;
  await writeReport(path, {
    protocol: "relkit.node-creation-result",
    version: 1,
    release: release ?? "unknown",
    template,
    manager,
    node: process.version.replace(/^v/u, ""),
    ...(digests[template] === undefined ? {} : { templateDigest: digests[template] }),
    steps,
    passed: steps.every((entry) => entry.outcome !== "failed"),
  });
}

await main();
