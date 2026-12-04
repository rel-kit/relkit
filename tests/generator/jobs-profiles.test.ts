/**
 * The tasks template runs its jobs on a Postgres `database` entry: it depends on `@relkit/postgres`
 * at the creator's published version, ships one Postgres service in `compose.yaml` with its
 * `DATABASE_URL` in `.env.local`, and its README starts the service before `relkit dev`.
 */
import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildCatalogProvider } from "../../packages/create-relkit/src/build-catalog.js";
import { generateProject, normalizeCreateOptions } from "../../packages/create-relkit/src/index.js";

test("the tasks starter runs jobs on a Postgres database entry with its service", async () => {
  const parent = await mkdtemp(join(tmpdir(), "relkit-jobs-starters-"));
  try {
    const options = normalizeCreateOptions([
      "relkit-tasks",
      "--template",
      "tasks",
      "--no-install",
      "--no-git",
    ]);
    const generated = await generateProject(options, {
      cwd: parent,
      templateRoot: resolve(import.meta.dir, "../../templates/default/v1"),
    });
    const read = (path: string) => readFile(join(generated.destination, path), "utf8");
    const manifest = JSON.parse(await read("package.json"));
    expect(manifest.dependencies["@relkit/postgres"]).toBe(
      buildCatalogProvider("@relkit/postgres"),
    );
    expect(manifest.dependencies).not.toHaveProperty("@relkit/local");
    expect(manifest.dependencies).not.toHaveProperty("@relkit/docker");
    const config = await read("relkit.config.ts");
    expect(config).toContain("database: { default: postgres() }");
    expect(config).not.toMatch(/docker\(|defaults:|jobs:/u);
    expect(await read("compose.yaml")).toContain("pgvector/pgvector:pg16@sha256:");
    expect(await read(".env.local")).toContain(
      "DATABASE_URL=postgres://postgres:dev@127.0.0.1:5432/app",
    );
    const readme = await read("README.md");
    expect(readme.indexOf("docker compose up -d")).toBeLessThan(readme.indexOf("bun run dev"));
    expect(readme).not.toContain("relkit local");
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});
