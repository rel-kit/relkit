/**
 * Throwaway applications for `relkit db migrate create | up | down | status`: a temporary root
 * with `relkit` (and `@relkit/postgres` when asked) linked from the workspace, a `relkit.config.ts`
 * with one database entry and a grouped `src/services/store/service.ts`. `run` executes the built
 * CLI there on Bun or Node and returns its exit code and output.
 */
import { afterEach } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const repository = resolve(import.meta.dir, "../../../..");
const cli = join(repository, "packages/cli/dist/bin.js");
const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/** The entity of the fixture's service; `extra` adds a column for a second migration. */
export function serviceSource(extra = "") {
  return `import { defineDatabase, defineEntity } from "relkit/database";
const Item = defineEntity("Item", (t) => ({ id: t.id(), title: t.string()${extra} }));
export default defineDatabase({ entities: { items: Item } });
`;
}

/**
 * Writes a file under the application root.
 * @param root - The root.
 * @param path - The relative path.
 * @param text - The contents.
 * @returns Completion.
 */
export async function write(root: string, path: string, text: string) {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

/**
 * Creates an application with one database service.
 * @param driver - `sqlite` or `postgres`.
 * @returns The root.
 */
export async function databaseApp(driver: "sqlite" | "postgres" = "sqlite") {
  const root = await realpath(await mkdtemp(join(tmpdir(), "relkit-db-migrate-app-")));
  roots.push(root);
  const dependencies: Record<string, string> = { relkit: "*" };
  await mkdir(join(root, "node_modules/@relkit"), { recursive: true });
  await symlink(join(repository, "packages/relkit"), join(root, "node_modules/relkit"));
  if (driver === "postgres") {
    dependencies["@relkit/postgres"] = "*";
    await symlink(
      join(repository, "integrations/packages/postgres"),
      join(root, "node_modules/@relkit/postgres"),
    );
  }
  await write(
    root,
    "package.json",
    JSON.stringify({ name: "migrate-fixture", type: "module", dependencies }),
  );
  await write(
    root,
    "relkit.config.ts",
    driver === "sqlite"
      ? `import { defineApp, defineEnv } from "relkit/config";\nimport { sqlite } from "relkit/database";\nexport default defineApp({ env: defineEnv({}), database: { default: sqlite() } });\n`
      : `import { defineApp, defineEnv } from "relkit/config";\nimport { postgres } from "@relkit/postgres";\nexport default defineApp({ env: defineEnv({}), database: { default: postgres() } });\n`,
  );
  await write(root, "src/services/store/service.ts", serviceSource());
  return root;
}

/**
 * Runs the built CLI in an application.
 * @param root - The application root.
 * @param args - CLI arguments; `--json` is added.
 * @param env - Extra environment.
 * @param node - Whether to run it on Node instead of Bun.
 * @returns The exit code, the parsed JSON result and stderr.
 */
export async function run(
  root: string,
  args: readonly string[],
  env: Record<string, string>,
  node = false,
) {
  const child = Bun.spawn([node ? "node" : process.execPath, cli, "--json", ...args], {
    cwd: root,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}");
  } catch {
    json = { raw: stdout };
  }
  return { code, json, stderr };
}
