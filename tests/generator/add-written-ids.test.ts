/**
 * One rule for `id` in scaffolded files (rel-kit/relkit#303): it is there only where the service
 * and the export name cannot give the stored ID, under a comment that says why. Leaving it out
 * changes no stored ID, trigger ID or job name.
 */
import { expect } from "bun:test";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ApplicationGraph } from "relkit/graph";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import {
  add,
  addTest as test,
  linkDependencies,
  project,
  registerAddCleanup,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

const SERVICE = "src/services/shop";
const requests = [
  ["error", "Sold Out"],
  ["event", "Item Sold"],
  ["event-function", "On Item Sold", "--event", "shop.itemSold"],
  ["task", "Count Stock", "--version", "1"],
  ["job", "Nightly Count", "--target", "shop.countStock"],
  ["cache", "Prices"],
  ["bucket", "Photos"],
  ["constants", "Limits"],
  ["prompt", "Pitch", "--text", "Be brief."],
];

/** Adds every kind to the service, checks the project and reads what was written. */
async function scaffolded(service?: string) {
  const root = await project("minimal");
  await add(root, ["service", "shop", "--no-install"]);
  if (service !== undefined) await writeFile(join(root, SERVICE, "service.ts"), service);
  for (const [kind, name, ...options] of requests)
    await add(root, [kind!, name!, "--service", "shop", ...options, "--no-install"]);
  await linkDependencies(root);
  const result = await checkProject({ projectRoot: root });
  const graph = JSON.parse(result.outputs.graph) as ApplicationGraph;
  const files = await readdir(join(root, SERVICE), { recursive: true });
  const sources = await Promise.all(
    files
      .filter((file) => /\/.+\.ts$/u.test(file))
      .map(async (file) => [file, await readFile(join(root, SERVICE, file), "utf8")] as const),
  );
  return {
    findings: withoutStarterExports(root, result.diagnostics),
    nodes: graph.nodes,
    events: await readFile(join(root, ".relkit/generated/event-registry.d.ts"), "utf8"),
    sources: Object.fromEntries(sources),
  };
}

/** The files that write an `id`, each with the line above it. */
function writtenIds(sources: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(sources).flatMap(([file, text]) => {
      const lines = text.split("\n");
      const at = lines.findIndex((line) => /^\s*(?:\{ )?id: "/u.test(line));
      return at < 0 ? [] : [[file, lines[at - 1]!.trim()]];
    }),
  );
}

test("a service that lists names gets an id only for an error and a job", async () => {
  const { findings, nodes, events, sources } = await scaffolded();
  expect(findings).toEqual([]);
  expect(writtenIds(sources)).toEqual({
    "errors/sold-out.error.ts": expect.stringContaining("// Part of the public error code"),
    "jobs/nightly-count.job.ts": expect.stringContaining("// The stored ID."),
  });
  const ids = nodes.map(({ id }) => id);
  expect(ids).toEqual(
    expect.arrayContaining([
      "shop.soldOut",
      "shop.itemSold",
      "shop.onItemSold",
      "relkit.event.shop.onItemSold.trigger",
      "task.shop.countStock",
      "shop.prices",
      "shop.photos",
    ]),
  );
  expect(nodes).toContainEqual(
    expect.objectContaining({ id: "job.shop.nightlyCount", name: "nightlyCount" }),
  );
  // `relkit check` writes the registry entry, so the event file holds no type of its own.
  expect(sources["events/item-sold.event.ts"]).not.toContain("declare global");
  expect(events).toContain('readonly "shop.itemSold": ');
  expect(sources["constants/limits.constants.ts"]).toContain(
    "context.constants.shop.limits.example",
  );
  expect(sources["constants/limits.constants.ts"]).toContain(
    'export const limits = defineConstants({ example: "replace-me" });',
  );
}, 60_000);

test("a service with member maps gets an id for each kind it cannot name", async () => {
  const { findings, nodes, sources } = await scaffolded(
    `import { defineService } from "relkit/services";\nimport { example } from "./functions/example.function.js";\n\nexport const shop = defineService({ id: "shop", functions: { example } });\n`,
  );
  // The member maps themselves are deprecated; nothing the scaffolds wrote is reported.
  const errors = findings.filter(({ severity }) => severity === "error");
  expect(errors.map(({ code }) => code)).toEqual(["RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS"]);
  const mapped = expect.stringContaining("// This service keeps maps of its members");
  expect(writtenIds(sources)).toEqual({
    "errors/sold-out.error.ts": expect.stringContaining("// Part of the public error code"),
    "events/item-sold.event.ts": mapped,
    "functions/on-item-sold.function.ts": mapped,
    "tasks/count-stock.task.ts": mapped,
    "jobs/nightly-count.job.ts": expect.stringContaining("// The stored ID."),
    "cache/prices.cache.ts": mapped,
    "buckets/photos.bucket.ts": mapped,
    "constants/limits.constants.ts": mapped,
    "prompts/pitch.prompt.ts": mapped,
  });
  expect(nodes).toContainEqual(
    expect.objectContaining({ id: "job.shop.nightly-count", name: "nightlyCount" }),
  );
}, 60_000);
