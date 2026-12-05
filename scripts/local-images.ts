/**
 * Pulls the Docker images of a template's `compose.yaml`, so measured starts do not include a
 * first-time image download. Templates without a `compose.yaml` need no service.
 */
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { CreateTemplate } from "create-relkit";

const root = resolve(import.meta.dir, "..");

/**
 * Lists the pinned images of a template's development services.
 * @param template - Template whose `compose.yaml` is read.
 * @returns Distinct image references in file order; none without a `compose.yaml`.
 */
export async function composeImages(template: CreateTemplate): Promise<readonly string[]> {
  const file = join(root, "templates/default/v1", template, "compose.yaml");
  const text = await readFile(file, "utf8").catch(() => "");
  return [...new Set([...text.matchAll(/^\s*image:\s*(\S+)/gmu)].map((match) => match[1]!))];
}

/**
 * Pulls every image the template's development services need before measurement.
 * @param template - Template about to be measured.
 * @returns Completion after each `docker pull` succeeds; templates without services do nothing.
 */
export async function pullTemplateImages(template: CreateTemplate): Promise<void> {
  for (const image of await composeImages(template)) {
    const child = Bun.spawn(["docker", "pull", "--quiet", image], {
      stdout: "inherit",
      stderr: "inherit",
    });
    const code = await child.exited;
    if (code !== 0) throw new Error(`docker pull ${image} failed (${code})`);
  }
}
