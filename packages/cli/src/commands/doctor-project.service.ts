/** Captures one doctor invocation's native authorities and preserves ordered prerequisite reports. */
import { join, resolve } from "node:path";
import { Context, Effect, Layer } from "effect";
import { GeneratorFileSystem, generatorFileSystemLive } from "../scaffolding/index.js";
import { CliFileSystem, fileSystemLayer } from "../services/filesystem.service.js";
import { CliModules, moduleLayer } from "../services/modules.service.js";
import { CliProcess, processLayer } from "../services/process.service.js";
import { CliCleanup, cleanupLayer } from "../services/cleanup.service.js";
import type { CliAdapterError } from "../cli-errors.js";
import { recordOf } from "../cli-failure.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import { readManifestEffect, versionChecksEffect } from "./doctor-compat.js";
import { checkConfigEffect, checkAppEffect } from "./doctor-config.js";
import { checkRootsEffect, checkPortsEffect, checkLockfileEffect } from "./doctor-checks.js";
import type { DoctorCheck, DoctorOperations, DoctorOptions, DoctorResult } from "./doctor.types.js";
import { CliDoctorToolchain, doctorToolchainLayer } from "./doctor-toolchain.service.js";
import {
  checkEnvironmentFilesEffect,
  checkManifestFields,
  checkRuntimeImportsEffect,
} from "./doctor-runtime.js";
import { projectPackageManager } from "create-relkit/package-manager";

/** Finite prerequisite domain; every report owns temporary files and child checks. */
export class CliDoctor extends Context.Service<CliDoctor, DoctorOperations>()(
  "relkit/cli/Doctor",
) {}

/**
 * Captures prerequisite capabilities without executing any check during acquisition.
 * @returns A doctor Layer requiring filesystem, modules, process, cleanup and catalog authority.
 */
export const doctorLive = makeDoctorLive({});

/** Captures per-invocation defaults without a shared mutable service.
 * @param defaults - Native check policy.
 * @returns The doctor graph retaining infrastructure requirements.
 */
function makeDoctorLive(defaults: DoctorOptions) {
  return Layer.effect(
    CliDoctor,
    Effect.gen(function* () {
      const files = yield* CliFileSystem;
      const modules = yield* CliModules;
      const processes = yield* CliProcess;
      const cleanup = yield* CliCleanup;
      const catalogs = yield* GeneratorFileSystem;
      const toolchain = yield* CliDoctorToolchain;
      return CliDoctor.of({
        check: Effect.fn("Doctor.check")((overrides: DoctorOptions) =>
          observeCli(
            "doctor.check",
            collectDoctorChecks(defaults, overrides).pipe(
              Effect.provideService(CliFileSystem, files),
              Effect.provideService(CliModules, modules),
              Effect.provideService(CliProcess, processes),
              Effect.provideService(CliCleanup, cleanup),
              Effect.provideService(GeneratorFileSystem, catalogs),
              Effect.provideService(CliDoctorToolchain, toolchain),
            ),
          ),
        ),
      });
    }),
  );
}

/**
 * Provides one fresh native graph while retaining injectable prerequisite policy.
 * @param options - Defaults for the command invocation; explicit command flags take precedence.
 * @returns A finite doctor Layer; no check or cache starts at construction.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * await Effect.runPromise(doctorProjectEffect({ skipPorts: true }).pipe(Effect.provide(doctorLiveLayer())));
 * ```
 */
export function doctorLiveLayer(options: DoctorOptions = {}): Layer.Layer<CliDoctor> {
  return makeDoctorLive(options).pipe(
    Layer.provide(
      Layer.mergeAll(
        fileSystemLayer,
        moduleLayer,
        processLayer,
        cleanupLayer,
        generatorFileSystemLive,
        doctorToolchainLayer,
      ),
    ),
  );
}

/**
 * Collects a report with explicitly provided prerequisite authority.
 * @param options - Project and check settings.
 * @returns A lazy report requiring CliDoctor.
 */
export const doctorProjectEffect = Effect.fn("Doctor.project")(
  (options: DoctorOptions = {}) => CliDoctor.use((doctor) => doctor.check(options)),
  (effect, _options: DoctorOptions = {}) => observeCli("doctor.project", effect),
);

/**
 * Preserves the public report Promise after all owned resources settle.
 * @param options - Existing project, native overrides and prerequisite policy.
 * @returns The existing immutable doctor result.
 */
export function doctorProject(options: DoctorOptions = {}): Promise<DoctorResult> {
  return runCliEffect(doctorProjectEffect(options), doctorLiveLayer(options));
}

/** Keeps a check that cannot run, such as one without its program, from ending the others. */
function reported(name: string) {
  return <Requirements>(
    check: Effect.Effect<DoctorCheck, CliAdapterError, Requirements>,
  ): Effect.Effect<DoctorCheck, never, Requirements> =>
    check.pipe(
      Effect.catch((error) =>
        Effect.succeed({
          name,
          ok: false,
          message: "The check could not run.",
          failure: recordOf(error, "RELKIT_DOCTOR_FAILED"),
        }),
      ),
    );
}

/** Executes checks lazily under the exact service authorities captured for this invocation. */
const collectDoctorChecks = Effect.fnUntraced(function* (
  defaults: DoctorOptions,
  overrides: DoctorOptions,
) {
  const options = { ...defaults, ...overrides };
  const root = resolve(options.projectRoot ?? process.cwd());
  const { manifest, failure } = yield* readManifestEffect(join(root, "package.json"));
  const checks: DoctorCheck[] = [...(yield* versionChecksEffect(manifest, root, failure))];
  const config = yield* checkConfigEffect(root);
  checks.push(config.check, yield* checkAppEffect(root, config.config));
  checks.push(
    yield* checkRuntimeImportsEffect(root, config.config).pipe(reported("runtime-imports")),
    yield* checkEnvironmentFilesEffect(root).pipe(reported("environment-files")),
  );
  const workspace = yield* (yield* CliFileSystem).exists(join(root, "pnpm-workspace.yaml"));
  checks.push(checkManifestFields(projectPackageManager(root), manifest ?? {}, workspace));
  checks.push(yield* checkRootsEffect(root).pipe(reported("relkit-roots")));
  checks.push(
    options.skipPorts
      ? { name: "ports", ok: true, message: "Port availability check skipped." }
      : yield* checkPortsEffect(config.config, options, options.portProbe).pipe(reported("ports")),
  );
  checks.push(yield* checkLockfileEffect(root, options.commandRunner).pipe(reported("lockfile")));

  return Object.freeze({
    ok: checks.every((check) => check.ok),
    command: "doctor" as const,
    projectRoot: root,
    checks: Object.freeze(checks.map((check) => Object.freeze(check))),
  });
});
