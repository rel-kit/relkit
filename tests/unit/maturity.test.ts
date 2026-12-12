/** Keeps package tiers, `@experimental` tags and docs Labs badges in line with the maturity table. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  MATURITY_FEATURES,
  maturityProblems,
  readLabsRoutes,
  readPackageTiers,
  type MaturityFeature,
} from "../../scripts/maturity.ts";

const root = resolve(import.meta.dir, "../..");
const fixture = await mkdtemp(join(tmpdir(), "relkit-maturity-"));

afterAll(() => rm(fixture, { recursive: true, force: true }));

async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(fixture, path)), { recursive: true });
  await writeFile(join(fixture, path), text);
}

const manifest = (name: string, maturity?: string) =>
  JSON.stringify({
    name,
    exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } },
    ...(maturity ? { relkit: { maturity } } : {}),
  });

// Scans every package source and docs page; CI runners take longer than the default 5 s.
test("the repository agrees with the maturity table", () => {
  expect(maturityProblems(root)).toEqual([]);
}, 30_000);

test("the provider and adapter contract is Core and documented by the provider-author guide", () => {
  const row = MATURITY_FEATURES.find(({ name }) => name === "Provider and adapter contract");
  expect(row?.tier).toBe("core");
  expect(row?.packages).toEqual(
    expect.arrayContaining(["relkit/provider", "relkit/runtime", "@relkit/testing", "@relkit/cli"]),
  );
  expect(row?.docs).toContain("/docs/integrations/author-a-provider");
});

test("every published package declares a tier", () => {
  const packages = readPackageTiers(root);
  expect(packages.length).toBeGreaterThan(40);
  expect(packages.filter(({ tier }) => tier !== "core" && tier !== "labs")).toEqual([]);
});

test("the initial assignment puts the plan's Labs features in Labs", () => {
  const tierOf = new Map(MATURITY_FEATURES.map(({ name, tier }) => [name, tier]));
  for (const name of ["Inngest job adapter", "Trigger.dev job adapter"])
    expect(tierOf.get(name)).toBe("labs");
  expect(tierOf.get("Built-in telemetry")).toBe("core");
});

test("the four database capabilities are Core in the table and their guides carry no Labs flag", () => {
  const tierOf = new Map(MATURITY_FEATURES.map(({ name, tier }) => [name, tier]));
  for (const name of [
    "Database filters",
    "Read replicas",
    "Database views",
    "Entity hooks and audit trail",
  ])
    expect(tierOf.get(name)).toBe("core");
  expect(
    readLabsRoutes(root).filter((route) => route.startsWith("/docs/modules/database")),
  ).toEqual([]);
});

test("Realtime is Core in the table and in the relkit manifest", () => {
  const row = MATURITY_FEATURES.find(({ name }) => name === "Realtime");
  expect(row?.tier).toBe("core");
  expect(row?.packages).toEqual(["relkit/realtime"]);
  const tier = readPackageTiers(root).find(({ name }) => name === "relkit/realtime")?.tier;
  expect(tier).toBe("core");
});

test("the agent adapters and graph workflows are Core in the table, the manifests and the docs", () => {
  const tierOf = new Map(MATURITY_FEATURES.map(({ name, tier }) => [name, tier]));
  expect(tierOf.get("Agent adapters (LangChain, DeepAgents and AI SDK)")).toBe("core");
  expect(tierOf.get("Graph workflows")).toBe("core");
  const tiers = new Map(readPackageTiers(root).map(({ name, tier }) => [name, tier]));
  for (const name of ["relkit/agent-adapters", "@relkit/langchain", "@relkit/ai-sdk"])
    expect(tiers.get(name)).toBe("core");
  expect(readLabsRoutes(root).filter((route) => route.startsWith("/docs/build/agents"))).toEqual(
    [],
  );
});

test("the Postgres durable backend is Core in the table and in its manifest", () => {
  const row = MATURITY_FEATURES.find(({ name }) => name === "Postgres durable backend");
  expect(row?.tier).toBe("core");
  expect(row?.packages).toEqual(["@relkit/postgres"]);
  const tier = readPackageTiers(root).find(({ name }) => name === "@relkit/postgres")?.tier;
  expect(tier).toBe("core");
});

test("a fixture with a missing tag, a stray tag, a missing tier and stale badges fails", async () => {
  await put("packages/labs-kit/package.json", manifest("@fixture/labs-kit", "labs"));
  await put(
    "packages/labs-kit/src/index.ts",
    [
      "/** Tagged. @experimental */",
      "export const tagged = 1;",
      "/** Missing its tag. */",
      "export function untagged(): void {}",
      'export { helper } from "./helper.js";',
    ].join("\n"),
  );
  await put("packages/labs-kit/src/helper.ts", "export type helper = string;\n");
  await put("packages/core-kit/package.json", manifest("@fixture/core-kit", "core"));
  await put(
    "packages/core-kit/src/index.ts",
    "/**\n * Stable.\n * @experimental\n */\nexport const stable = 1;\n",
  );
  await put("packages/no-tier/package.json", manifest("@fixture/no-tier"));
  await put("packages/no-tier/src/index.ts", "export const value = 1;\n");
  await put("apps/docs/content/docs/labs-kit.mdx", "---\ntitle: Labs kit\n---\n");
  await put("apps/docs/content/docs/core-kit/index.mdx", "---\ntitle: Core kit\nlabs: true\n---\n");
  const features: MaturityFeature[] = [
    { name: "Labs kit", tier: "labs", packages: ["@fixture/labs-kit"], docs: ["/docs/labs-kit"] },
    { name: "Core kit", tier: "core", packages: ["@fixture/core-kit"], docs: ["/docs/core-kit"] },
  ];
  expect(maturityProblems(fixture, features)).toEqual([
    '@fixture/no-tier: set "relkit.maturity" to "core" or "labs" in its package.json',
    "@fixture/no-tier is not in the maturity table",
    "@fixture/labs-kit export untagged has no @experimental tag (packages/labs-kit/src/index.ts:4)",
    "@fixture/labs-kit export helper has no @experimental tag (packages/labs-kit/src/helper.ts:1)",
    "packages/core-kit/src/index.ts:3: Core packages must not tag declarations @experimental",
    '/docs/labs-kit needs "labs: true" (Labs kit)',
    "/docs/core-kit is flagged Labs but documents Core feature Core kit",
  ]);
});

test("the pull request template and CONTRIBUTING record the feature freeze", async () => {
  const template = await readFile(join(root, ".github/pull_request_template.md"), "utf8");
  expect(template).toMatch(/new feature area[^\n]*approved OpenSpec change/iu);
  const contributing = await readFile(join(root, "CONTRIBUTING.md"), "utf8");
  expect(contributing).toContain("## Stop-doing rules");
  expect(contributing).toContain("https://relkit.dev/docs/maturity");
});

test("a new feature area names an outside application in all four policy places", async () => {
  const read = (path: string) => readFile(join(root, path), "utf8");
  const section = (text: string, heading: string) => {
    const start = text.indexOf(heading);
    expect(start).toBeGreaterThan(-1);
    const end = text.indexOf("\n## ", start + heading.length);
    return text.slice(start, end === -1 ? undefined : end);
  };
  const outside = /application outside this repository that\s+asked for/u;
  const maturity = section(
    await read("apps/docs/content/docs/maturity.mdx"),
    "## New feature areas start in Labs [#new-feature-areas]",
  );
  expect(maturity).toMatch(outside);
  expect(maturity).toMatch(/Samples, templates and examples in this repository do\s+not count/u);
  expect(maturity).toMatch(/issue or discussion opened by the\s+application's maintainer/u);
  expect(maturity).toMatch(/private application counts/u);
  expect(maturity).toMatch(/the change waits/u);
  expect(maturity).toMatch(/work inside an existing feature area/u);
  const roadmap = section(
    await read("apps/docs/content/docs/roadmap.mdx"),
    "## How a new feature area starts [#new-feature-areas]",
  );
  expect(roadmap).toMatch(outside);
  expect(roadmap).toContain("(/docs/maturity#new-feature-areas)");
  const contributing = await read("CONTRIBUTING.md");
  expect(section(contributing, "## Stop-doing rules")).toMatch(outside);
  expect(contributing).toMatch(
    /\| A new feature area names an application outside[^\n]*\| Advisory/u,
  );
  const checklist = section(await read(".github/pull_request_template.md"), "## Review checklist");
  expect(checklist).toMatch(outside);
});
