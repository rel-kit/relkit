/**
 * Proves the repaired auth image with physically enforced local resource limits. The image is
 * built from the application's source with the `Dockerfile` that `relkit docker` writes.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCommand } from "../../pack-and-smoke-create-relkit-support.js";
import { cleanupDocker } from "./production-docker-owner.js";
import type { DockerOwner } from "./production-docker-owner.types.js";
import { exerciseDockerImage } from "./production-docker-runtime.js";

/**
 * Uses one builder and one runtime container, and always removes their exact owned identities.
 * @param root - Relocated application root whose pristine migrated database the runtime mounts.
 * @param source - Installed application source the image is built from.
 * @param registryPort - Actual listener port reachable by the fixture container through host.docker.internal.
 * @returns After bounded image/runtime acceptance and exact owned-object cleanup, rejecting any retained failure.
 */
export async function verifyDockerProduction(
  root: string,
  source: string,
  registryPort: number,
): Promise<void> {
  const id = `relkit-production-${crypto.randomUUID()}`;
  const names: DockerOwner = {
    builder: id,
    image: `${id}:auth`,
    container: `${id}-auth`,
    builderCreated: false,
  };
  await runCommand(
    ["run", "--no-env-file", "node_modules/@relkit/cli/dist/bin.js", "docker"],
    source,
  );
  const original = await readFile(join(source, "Dockerfile"), "utf8");
  let failure: Error | undefined;
  console.log(JSON.stringify({ dockerOwner: names }));
  try {
    await exerciseDockerImage(root, source, registryPort, original, names);
  } catch (cause) {
    failure = new Error("Production Docker acceptance failed", { cause });
  } finally {
    const errors = await cleanupDocker(names, failure !== undefined);
    try {
      await writeFile(join(source, "Dockerfile"), original);
    } catch (cause) {
      errors.push(new Error("Fixture Dockerfile restoration failed", { cause }));
    }
    if (failure !== undefined || errors.length > 0)
      throw new AggregateError(
        [...(failure === undefined ? [] : [failure]), ...errors],
        "Production Docker proof or cleanup failed",
      );
  }
}
