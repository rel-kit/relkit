/**
 * A package made by `create-relkit --export` (Labs) passes `relkit check` with no diagnostic and
 * builds a library; `relkit add service <name> --export` adds a second exported service that
 * `src/index.ts` re-exports, and a plain `add service` leaves the entry module alone. In a
 * flat-layout project, which the check and the build do not read, `--export` is refused.
 */
import { expect } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import { runCli } from "../../packages/cli/src/main.ts";
import { normalizeAddRequest, planAdd } from "../../packages/cli/src/scaffolding/index.ts";
import { generateProject, normalizeCreateOptions } from "../../packages/create-relkit/src/index.js";
import { add, linkDependencies, project, registerAddCleanup } from "./add-acceptance-fixture.js";
import { addTest as test } from "./add-acceptance-fixture.js";

registerAddCleanup();

const templateRoot = resolve(import.meta.dir, "../../templates/default/v1");

/**
 * Creates a package with `--export`, without installing, and links the workspace's packages.
 * @param run - Assertions on the created package's root.
 * @returns Completion after the assertions; the parent directory is removed either way.
 */
async function withCreatedPackage(run: (root: string) => Promise<void>): Promise<void> {
  const parent = await mkdtemp(join(tmpdir(), "relkit-export-create-"));
  try {
    const created = await generateProject(
      normalizeCreateOptions(["demo-package", "--export", "--no-install", "--no-git"]),
      { cwd: parent, templateRoot },
    );
    expect(created.template).toBe("package");
    await linkDependencies(created.destination);
    // The library build compiles with the package's own TypeScript, the templates' 5.9.
    await symlink(
      resolve(import.meta.dir, "../../tools/typescript-api/node_modules/typescript"),
      join(created.destination, "node_modules/typescript"),
    );
    await run(created.destination);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
}

test(
  "a package created with --export passes the check with no diagnostic",
  () =>
    withCreatedPackage(async (root) => {
      const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
      expect(manifest.name).toBe("demo-package");
      expect(manifest.peerDependencies).toHaveProperty("relkit");
      expect(manifest.exports["."]).toEqual({
        types: "./dist/index.d.ts",
        import: "./dist/index.js",
      });
      expect(await readFile(join(root, "src/index.ts"), "utf8")).toContain(
        'export { default as hello } from "./services/hello/export.js";',
      );
      const result = await checkProject({ projectRoot: root });
      expect(result.diagnostics).toEqual([]);
    }),
  60_000,
);

test(
  "relkit build of a package created with --export writes dist/index.js and suggests GET /greet",
  () =>
    withCreatedPackage(async (root) => {
      const output: string[] = [];
      const code = await runCli(["build", "--project-root", root], {
        io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
        installSignalHandlers: false,
      });
      expect(code, output.join("\n")).toBe(0);
      expect((await stat(join(root, "dist/index.js"))).isFile()).toBe(true);
      // The dev route is under /hello, so an importer is never offered the root path.
      expect(output.join("\n")).toContain("  Mounts:     GET /greet -> hello.greet");
      const contract = JSON.parse(
        await readFile(join(root, ".relkit/generated/contract.json"), "utf8"),
      );
      expect(contract.hello.mounts).toEqual([
        { kind: "route", method: "GET", options: {}, path: "/greet", target: "hello.greet" },
      ]);
    }),
  120_000,
);

test("add service --export re-exports a second service; add service without it does not", async () => {
  const root = await project("package");
  await add(root, ["service", "second", "--export", "--no-install"]);
  for (const file of ["service.ts", "export.ts", "props.ts", "hooks/format-name.hook.ts"])
    expect((await stat(join(root, "src/services/second", file))).isFile()).toBe(true);
  const entry = await readFile(join(root, "src/index.ts"), "utf8");
  expect(entry.split("\n").filter((line) => line.startsWith("export "))).toEqual([
    'export { default as hello } from "./services/hello/export.js";',
    'export { default as second } from "./services/second/export.js";',
  ]);
  await add(root, ["service", "third", "--no-install"]);
  expect(await readFile(join(root, "src/index.ts"), "utf8")).toBe(entry);
  await linkDependencies(root);
  const result = await checkProject({ projectRoot: root });
  expect(result.diagnostics).toEqual([]);
}, 60_000);

test("add service --export refuses a flat-layout project before any write", async () => {
  const root = await project("api");
  await rm(join(root, "src/services"), { recursive: true });
  await rm(join(root, "src/routes"), { recursive: true });
  await mkdir(join(root, "src/accounts"), { recursive: true });
  await writeFile(
    join(root, "src/accounts/service.ts"),
    'import { defineService } from "relkit/services";\n\nexport default defineService({ id: "accounts" });\n',
  );
  await expect(
    planAdd(normalizeAddRequest(["service", "billing", "--export", "--project-root", root])),
  ).rejects.toMatchObject({ message: expect.stringContaining("grouped layout") });
  expect(existsSync(join(root, "src/billing"))).toBe(false);
});
