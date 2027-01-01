/**
 * A service whose folder has more than one word (rel-kit/relkit#302): the folder is kebab-case, the
 * members are named by it in camelCase, and the service keeps the folder's name as its stored ID.
 * Every add kind, the check and the build accept it, and an application that already stores
 * hyphenated IDs keeps them.
 */
import { expect } from "bun:test";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { ApplicationGraph } from "relkit/graph";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import { runCli } from "../../packages/cli/src/main.ts";
import {
  add,
  addTest as test,
  linkDependencies,
  project,
  registerAddCleanup,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

const FOLDER = "src/services/pub-settings";

/** Every service-scoped kind, with the service named in each spelling a user may type. */
const requests = [
  ["service", "pub_settings"],
  ["error", "Issue", "--service", "pub_settings"],
  ["event", "Updated", "--service", "pubSettings"],
  ["function", "Do Work", "--service", "pub-settings"],
  ["event-function", "On Updated", "--service", "pub-settings", "--event", "pubSettings.updated"],
  ["task", "Work", "--service", "pub-settings"],
  ["job", "Nightly Work", "--service", "pub-settings", "--target", "pubSettings.work"],
  ["cache", "State", "--service", "pub-settings"],
  ["bucket", "Files", "--service", "pub-settings"],
  ["constants", "Limits", "--service", "pub-settings"],
  ["tool", "Run Work", "--service", "pub-settings", "--target", "pubSettings.doWork"],
  ["prompt", "Policy", "--service", "pub-settings", "--text", "Be concise."],
  [
    ...["agent", "Worker", "--service", "pub-settings"],
    ...["--tool", "pubSettings.runWork", "--prompt", "pubSettings.policy"],
  ],
  [
    ...["route", "/work", "--mode", "service-route"],
    ...["--service", "pub-settings", "--map", "GET=doWork"],
  ],
] as const;

/** Writes one file of a project, with its folders. */
async function write(root: string, path: string, text: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

/** The check's findings beside the starter's own, and the stored ID and owner of each node. */
async function checked(root: string) {
  await linkDependencies(root);
  const result = await checkProject({ projectRoot: root });
  const graph = JSON.parse(result.outputs.graph) as ApplicationGraph;
  const owned = graph.nodes.filter(({ domainId }) => domainId === "pub-settings");
  return {
    findings: withoutStarterExports(root, result.diagnostics),
    ids: owned.map(({ id }) => id).sort(),
    graph,
  };
}

/** Runs `relkit build` in process. */
async function build(root: string) {
  const output: string[] = [];
  const code = await runCli(["build", "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
  });
  return { code, output: output.join("\n") };
}

const source = (id?: string) => `import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const example = defineFunction({${id === undefined ? "" : `\n  id: "${id}",`}
  input: z.object({}),
  output: z.object({ ok: z.boolean() }),
  handler: () => ({ ok: true }),
});
`;

test("every spelling of a multi-word name adds the same service, which passes the check", async () => {
  const files = [];
  for (const name of ["pub_settings", "pubSettings", "pub-settings"]) {
    const root = await project("minimal");
    await add(root, ["service", name, "--no-install"]);
    const { findings, ids } = await checked(root);
    expect(findings, name).toEqual([]);
    expect(ids, name).toEqual(["pub-settings", "pubSettings.example"]);
    files.push(await readFile(join(root, FOLDER, "service.ts"), "utf8"));
  }
  expect(files[0]).toContain(
    'export const pubSettings = defineService({ functions: ["pubSettings.example"] });',
  );
  expect(new Set(files).size).toBe(1);
}, 60_000);

test("every add kind works in a multi-word service, which then builds", async () => {
  const root = await project("minimal");
  for (const args of requests) await add(root, [...args, "--no-install"]);
  const { findings, ids, graph } = await checked(root);
  expect(findings).toEqual([]);
  expect(ids).toEqual(
    expect.arrayContaining([
      "job.pubSettings.nightlyWork",
      "pub-settings",
      "pubSettings.doWork",
      "pubSettings.files",
      "pubSettings.issue",
      "pubSettings.onUpdated",
      "pubSettings.runWork",
      "pubSettings.state",
      "pubSettings.updated",
      "pubSettings.worker",
      "task.pubSettings.work",
    ]),
  );
  expect(graph.edges).toContainEqual(
    expect.objectContaining({ from: "pub-settings", to: "pubSettings.doWork" }),
  );
  expect(await readFile(join(root, "src/routes/work/route.ts"), "utf8")).toContain(
    'GET: "pubSettings.doWork"',
  );
  const built = await build(root);
  expect(built.code, built.output).toBe(0);
}, 60_000);

test("a multi-word service written by hand passes the check and is called by its name", async () => {
  const root = await project("minimal");
  await write(
    root,
    `${FOLDER}/service.ts`,
    `import { defineService } from "relkit/services";\n\nexport const pubSettings = defineService({ functions: ["pubSettings.example"] });\n`,
  );
  await write(root, `${FOLDER}/functions/example.function.ts`, source());
  await write(
    root,
    "src/services/hello/functions/caller.function.ts",
    source()
      .replace("const example", "const caller")
      .replace(
        "  handler: () => ({ ok: true }),",
        [
          '  dependencies: { functions: ["pubSettings.example"] },',
          "  handler: (_input, context) => context.functions.pubSettings.example({}),",
        ].join("\n"),
      ),
  );
  const { findings, ids } = await checked(root);
  expect(findings).toEqual([]);
  expect(ids).toEqual(["pub-settings", "pubSettings.example"]);
}, 60_000);

test("hyphenated IDs an application already stores stay as they are", async () => {
  const forms = {
    names: `import { defineService } from "relkit/services";\n\nexport const pubSettings = defineService({ functions: ["pubSettings.example"] });\n`,
    maps: `import { defineService } from "relkit/services";\nimport { example } from "./functions/example.function.js";\n\nexport const pubSettings = defineService({ id: "pub-settings", functions: { example } });\n`,
  };
  for (const [form, service] of Object.entries(forms)) {
    const root = await project("minimal");
    await write(root, `${FOLDER}/service.ts`, service);
    await write(root, `${FOLDER}/functions/example.function.ts`, source("pub-settings.example"));
    const { findings, ids } = await checked(root);
    expect(
      findings.map(({ code }) => code),
      form,
    ).not.toContain("RELKIT_ID_INVALID");
    expect(ids, form).toEqual(["pub-settings", "pub-settings.example"]);
  }
}, 60_000);

test("a multi-word exported service builds with its hooks, middleware and mounts", async () => {
  const root = await project("package");
  await add(root, ["service", "pub_settings", "--export", "--no-install"]);
  await write(
    root,
    `${FOLDER}/middleware/track.middleware.ts`,
    `import { defineMiddleware } from "relkit/routes";\n\nexport const track = defineMiddleware({ handler: async (_context, next) => next() });\n`,
  );
  await write(
    root,
    "src/routes/middleware/track.middleware.ts",
    `import { defineMiddleware } from "relkit/routes";\n\nexport const track = defineMiddleware("*", "pubSettings.track");\n`,
  );
  const service = join(root, FOLDER, "service.ts");
  await writeFile(
    service,
    (await readFile(service, "utf8")).replace(
      "defineService({",
      'defineService({ middleware: ["pubSettings.track"],',
    ),
  );
  const { findings } = await checked(root);
  expect(findings).toEqual([]);
  // The library build compiles with the package's own TypeScript, the templates' 5.9.
  await symlink(
    resolve(import.meta.dir, "../../tools/typescript-api/node_modules/typescript"),
    join(root, "node_modules/typescript"),
  );
  const built = await build(root);
  expect(built.code, built.output).toBe(0);
  const contract = JSON.parse(
    await readFile(join(root, ".relkit/generated/contract.json"), "utf8"),
  );
  expect(contract.pubSettings).toMatchObject({
    service: "pubSettings",
    members: { function: [{ name: "pubSettings.greet", exposure: "public" }] },
    hooks: { formatName: { required: false } },
    middleware: ["pubSettings.track"],
    mounts: [{ kind: "middleware", target: "pubSettings.track", path: "*" }],
  });
}, 120_000);
