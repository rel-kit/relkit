/**
 * Composes selected toolchain, credential, filesystem and lockfile diagnostics.
 * Port selection lives in doctor-ports so application checks do not acquire or
 * probe the independently installed inspector UI.
 */
import { Effect, Layer } from "effect";
import type { LoadedToolingConfig } from "../compiler/index.js";
import { doctorCommandEffect, availablePortEffect } from "./doctor-native.js";
import { lockfileReason } from "./doctor-lockfile-reason.js";
import { checkPortsEffect } from "./doctor-ports.js";
export { checkPortsEffect } from "./doctor-ports.js";
import { runCliEffect, observeCli } from "../cli-runtime.js";
import { processLayer } from "../services/process.service.js";
import { checkRootsEffect } from "./doctor-roots.js";
import { cleanupLayer } from "../services/cleanup.service.js";
import { fileSystemLayer } from "../services/filesystem.service.js";
import type { DoctorCheck, DoctorCommandRunner, DoctorOptions } from "./doctor.types.js";
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";
import { runtime } from "../runtime/index.js";
export { checkRootsEffect, availablePortEffect };

/** Runs the established frozen dry-run check.
 * @param root - Project root.
 * @param runner - Optional native callback.
 * @returns The lazy compatibility result.
 */
export const checkLockfileEffect = Effect.fn("Doctor.lockfile")(
  function* (root: string, runner?: DoctorCommandRunner) {
    const manager = packageManagerCommands(projectPackageManager(root));
    const executable =
      manager.name === "bun" && runtime.name === "bun"
        ? process.execPath
        : (runtime.processes.which(manager.name) ?? manager.name);
    const result = yield* doctorCommandEffect([executable, ...manager.frozenCheck], root, runner);
    if (result.exitCode === 0)
      return { name: "lockfile", ok: true, message: "Frozen lockfile is consistent." };
    // The package manager's own words say which dependency does not match the lockfile.
    const reason = lockfileReason(result.output ?? "", root);
    return {
      name: "lockfile",
      ok: false,
      message: "Frozen lockfile consistency check failed.",
      ...(reason.length === 0
        ? {}
        : {
            details: {
              packageManager: manager.name,
              command: [manager.name, ...manager.frozenCheck].join(" "),
              reason,
            },
          }),
    };
  },
  (effect) => observeCli("doctor.lockfile", effect),
);

/** Preserves writable-root checks.
 * @param root - Project root.
 * @returns The report after marker cleanup.
 */
export function checkRoots(root: string): Promise<DoctorCheck> {
  return runCliEffect(checkRootsEffect(root), Layer.merge(fileSystemLayer, cleanupLayer));
}

/** Preserves configured port checks.
 * @param config - Validated config.
 * @param options - Port policy.
 * @param probe - Optional native probe.
 * @returns The original ordered result.
 */
export function checkPorts(
  config: LoadedToolingConfig | undefined,
  options: DoctorOptions,
  probe?: (port: number) => Promise<boolean>,
): Promise<DoctorCheck> {
  return runCliEffect(checkPortsEffect(config, options, probe), cleanupLayer);
}

/** Preserves frozen lockfile checks.
 * @param root - Project root.
 * @param runner - Optional command authority.
 * @returns The original lockfile result.
 */
export function checkLockfile(root: string, runner?: DoctorCommandRunner): Promise<DoctorCheck> {
  return runCliEffect(checkLockfileEffect(root, runner), processLayer);
}

/** Preserves standalone finite port probing.
 * @param port - Candidate port.
 * @returns Availability after listener close.
 */
export function availablePort(port: number): Promise<boolean> {
  return runCliEffect(
    availablePortEffect(port).pipe(Effect.map((available) => available === true)),
    cleanupLayer,
  );
}
