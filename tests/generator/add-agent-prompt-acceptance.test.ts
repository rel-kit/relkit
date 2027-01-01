/**
 * An agent added next to a prompt builds, and keeps the prompt: the built graph names the
 * prompt's stored ID (https://github.com/rel-kit/relkit/issues/305). The build validates the graph
 * the check wrote, which is where the missing ID stopped it.
 */
import { expect } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import {
  add,
  addTest as test,
  linkDependencies,
  project,
  registerAddCleanup,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

test("an agent added next to a prompt builds with that prompt", async () => {
  const root = await project("minimal");
  for (const args of [
    ["service", "settings"],
    ["prompt", "thing-policy", "--service", "settings", "--text", "Be brief."],
    ["agent", "helper", "--service", "settings", "--prompt", "settings.thingPolicy"],
  ])
    await add(root, [...args, "--no-install"]);
  await linkDependencies(root);

  const built = await buildProject({ projectRoot: root });
  expect(built.diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  expect(built.ok).toBe(true);

  const source = await readFile(join(root, ".relkit/generated/application.graph.json"), "utf8");
  const { nodes } = JSON.parse(source) as {
    readonly nodes: readonly { readonly id: string; readonly instructions?: object }[];
  };
  expect(nodes.find(({ id }) => id === "settings.helper")?.instructions).toEqual({
    promptId: "settings.thingPolicy",
  });
}, 120_000);
