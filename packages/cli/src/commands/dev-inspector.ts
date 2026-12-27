/**
 * Reads the application's backend port through explicit compiler authority.
 * Inspection starts only when enabled in authored configuration; its bind policy
 * is unrelated to the independently launched standalone UI.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Layer } from "effect";
import { CliCompiler, compilerLayer } from "../services/compiler.service.js";
import { CliModules, moduleLayer } from "../services/modules.service.js";
import { CliFailureError, cliTry } from "../cli-errors.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import type { DevelopmentPorts } from "./dev-inspector.types.js";
import type { LoadedToolingConfig } from "../compiler/config-loader-types.types.js";
import { resolveApplicationPort } from "./ports.js";

/**
 * Reads authored configuration through explicit import/compiler authority.
 * @param projectRoot - Authored project root.
 * @param backendPort - Optional command override.
 * @param inspectorPort - Retired flag, rejected with standalone-tool guidance.
 * @param source - Captured invocation environment.
 * @returns Validated ports and inspector launch policy.
 */
export const developmentPortsEffect = Effect.fn("Dev.ports")(
  function* (
    projectRoot: string,
    backendPort?: number,
    inspectorPort?: number,
    source: Readonly<Record<string, string | undefined>> = process.env,
  ) {
    yield* cliTry("dev.ports.resolve", () => rejectInspectorPort(inspectorPort));
    const compiler = yield* CliCompiler;
    const modules = yield* CliModules;
    const loaded = yield* modules.load(
      `${pathToFileURL(join(projectRoot, "relkit.config.ts")).href}?relkit_dev=${crypto.randomUUID()}`,
    );
    const config = yield* compiler.loadConfig(loaded.default ?? loaded, projectRoot);
    return yield* configuredPortsEffect({ config, backendPort, source });
  },
  (
    effect,
    _root: string,
    _backend?: number,
    _inspector?: number,
    _source: Readonly<Record<string, string | undefined>> = process.env,
  ) => observeCli("dev.ports", effect),
);

/**
 * Rejects the retired `--inspector-port` flag before any work.
 * @param inspectorPort - The flag's value, when given.
 * @throws A `RELKIT_DEV_USAGE` failure with the standalone-tool guidance.
 */
export function rejectInspectorPort(inspectorPort: number | undefined): void {
  if (inspectorPort !== undefined)
    throw new CliFailureError({
      code: "RELKIT_DEV_USAGE",
      message:
        "--inspector-port moved to the standalone inspector; run relkit inspector --port, and configure inspector.connection.port for the bridge.",
      exitCode: 2,
    });
}

/**
 * Resolves the backend port and the Inspector bridge from a loaded configuration, such as the
 * one a check (cached or fresh) already holds, so the CLI need not import `relkit.config.ts`.
 * @param request - Loaded tooling configuration, the optional command override of the backend
 *   port and the captured invocation environment.
 * @returns Validated ports and inspector launch policy.
 */
export const configuredPortsEffect = Effect.fn("Dev.configuredPorts")(function* (request: {
  readonly config: Pick<LoadedToolingConfig, "server" | "inspector">;
  readonly backendPort: number | undefined;
  readonly source: Readonly<Record<string, string | undefined>>;
}) {
  const { config, backendPort, source } = request;
  return yield* cliTry("dev.ports.resolve", (): DevelopmentPorts => ({
    backend: resolveApplicationPort({
      ...(backendPort === undefined ? {} : { flag: backendPort }),
      source,
      configured: config.server.port,
    }),
    inspector: config.inspector.enabled ? config.inspector.connection : false,
  }));
});

/** Resolves the explicitly selected application bridge without looking up UI assets.
 * @param projectRoot - Authored root.
 * @param inspectorPort - Optional override.
 * @param source - Environment.
 * @returns Public inspector policy.
 */
export async function configuredInspectorOptions(
  projectRoot: string,
  inspectorPort?: number,
  source: Readonly<Record<string, string | undefined>> = process.env,
): Promise<DevelopmentPorts["inspector"]> {
  return (await developmentPorts(projectRoot, undefined, inspectorPort, source)).inspector;
}

/** Restores validated backend and inspector ports at the public Promise boundary.
 * @param projectRoot - Authored root.
 * @param backendPort - Optional override.
 * @param inspectorPort - Optional override.
 * @param source - Environment.
 * @returns Public validated listener policy.
 */
export function developmentPorts(
  projectRoot: string,
  backendPort?: number,
  inspectorPort?: number,
  source: Readonly<Record<string, string | undefined>> = process.env,
): Promise<DevelopmentPorts> {
  return runCliEffect(
    developmentPortsEffect(projectRoot, backendPort, inspectorPort, source),
    Layer.merge(compilerLayer, moduleLayer),
  );
}
