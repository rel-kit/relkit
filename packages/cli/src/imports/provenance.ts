/**
 * The provenance warning of an import (design D30, Labs): `relkit add service --from` and `--update`
 * read the installed version's entry in the project's registry and print one warning line when it
 * has no provenance attestation (`dist.attestations`) or the registry cannot be reached. Provenance
 * tells where a package was built, not that its code is safe. The warning never blocks and changes
 * nothing: every failure becomes the warning, and so does a registry that does not answer in time.
 */
import { Duration, Effect, Layer, Option } from "effect";
import { fileSystemLayer } from "../services/filesystem.service.js";
import { httpLayer } from "../services/http.service.js";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { importWarning } from "./import-warnings.js";
import { REGISTRY_UNREACHABLE, registryVersionEffect } from "./registry-client.js";
import { RegistryLimits } from "./registry-limits.js";

const PROVENANCE = "RELKIT_SERVICE_PROVENANCE_UNKNOWN";

/**
 * The warning for an installed package version, if it needs one.
 * @param projectRoot - The application root, whose configured registry is read.
 * @param packageName - The package's name.
 * @param version - The installed version.
 * @returns The warning, or none when the version has a provenance attestation. It never fails
 *   and needs no service: it brings its own file system and HTTP client.
 * @experimental
 */
export const provenanceWarningEffect = Effect.fn("Imports.provenanceWarning")(function* (
  projectRoot: string,
  packageName: string,
  version: string,
) {
  const name = `${packageName}@${version}`;
  const limits = yield* RegistryLimits;
  const entry = yield* registryVersionEffect(projectRoot, packageName, version).pipe(
    Effect.provide(Layer.merge(httpLayer, fileSystemLayer)),
    Effect.map((found) => ({ found, causes: [] })),
    Effect.timeoutOrElse({
      duration: limits.provenance,
      orElse: () =>
        Effect.succeed({
          found: undefined,
          causes: [
            createFailure({
              code: REGISTRY_UNREACHABLE,
              message: `The registry did not answer in ${Duration.format(limits.provenance)}.`,
            }),
          ],
        }),
    }),
    Effect.catchDefect((defect) => Effect.fail(defect)),
    Effect.catch((error) =>
      Effect.succeed({
        found: undefined,
        causes: [recordOf(error, REGISTRY_UNREACHABLE)],
      }),
    ),
  );
  if (entry.found === undefined)
    return Option.some(
      importWarning(PROVENANCE, `The provenance of ${name} could not be checked.`, entry.causes),
    );
  const attestations = entry.found.dist.attestations;
  if (attestations === undefined || attestations === null)
    return Option.some(
      importWarning(
        PROVENANCE,
        `${name} has no provenance attestation in ${entry.found.config.registry}.`,
      ),
    );
  return Option.none<Failure>();
});
