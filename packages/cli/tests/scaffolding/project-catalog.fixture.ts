/** Verifies CLI-owned project catalog fixture behavior through retained creator services, preserving typed failures and awaited fixture cleanup. */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PlanBuilder } from "../../src/scaffolding/plan-builder.js";
import { SCAFFOLD_DEPENDENCIES } from "create-relkit/scaffold-catalog";
import type { ScaffoldDependencyName } from "create-relkit/scaffold-catalog.types";

export async function withProject(
  run: (root: string) => Promise<void>,
  extra: Readonly<Record<string, unknown>> = {},
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "relkit-project-catalog-"));
  try {
    await writeFile(
      join(root, "package.json"),
      `${JSON.stringify(
        {
          name: "catalog-example",
          dependencies: { "better-auth": SCAFFOLD_DEPENDENCIES["better-auth"].version },
          scripts: {},
          ...extra,
        },
        null,
        2,
      )}\n`,
    );
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

export function catalogBuilder(
  root: string,
  install = true,
  dependencies: readonly ScaffoldDependencyName[] = ["better-auth"],
): PlanBuilder {
  const builder = new PlanBuilder(
    { kind: "function", name: "value", internal: false, projectRoot: root, install },
    {
      projectRoot: root,
      packagePath: join(root, "package.json"),
      appPath: join(root, "relkit.config.ts"),
      appFactory: "defineApp",
      services: [],
      artifacts: [],
      profiles: [],
    },
  );
  for (const name of dependencies) builder.dependency(name);
  return builder;
}
