/**
 * An import of a removed RelKit package fails `relkit check` with the runtime's own message and the
 * sentence that names the replacement, whether `relkit.config.ts` or a source file imports it. A
 * database entry whose driver package is not installed is `RELKIT_DB_DEPENDENCY`.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../src/main.js";
import {
  missingDatabaseDriver,
  REMOVED_PACKAGES,
  withRemovedPackageHint,
} from "../src/compiler/discovery/removed-packages.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const POSTGRES_JOBS = "Jobs run on Postgres: database: { default: postgres() }.";

/**
 * Runs `relkit --json check` in process and returns its diagnostics.
 * @param root - Project root.
 * @returns The exit code and the reported diagnostics.
 */
async function check(root: string) {
  const stdout: string[] = [];
  const code = await runCli(["--json", "check", "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (entry) => stdout.push(entry), stderr: () => undefined },
  });
  const { diagnostics } = JSON.parse(stdout.join("\n")) as {
    diagnostics: { code: string; message: string; file?: string }[];
  };
  return { code, diagnostics };
}

test("check reports effectMq() in relkit.config.ts with Postgres jobs", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(
    join(root, "relkit.config.ts"),
    [
      'import { defineApp } from "relkit";',
      'import { effectMq } from "@relkit/effect-mq";',
      'export default defineApp({ id: "minimal-app", providers: { mq: effectMq() } });',
      "",
    ].join("\n"),
  );
  const { code, diagnostics } = await check(root);
  expect(code).not.toBe(0);
  expect(diagnostics).toEqual([
    expect.objectContaining({
      code: "RELKIT_CHECK_FAILED",
      message: expect.stringContaining("@relkit/effect-mq"),
    }),
  ]);
  expect(diagnostics[0]?.message).toContain(POSTGRES_JOBS);
  expect(diagnostics[0]?.message).not.toContain(root);
}, 60_000);

test("check reports a source file that imports a removed package with its replacement", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const file = "src/hello/functions/hello.function.ts";
  const source = await readFile(join(root, file), "utf8");
  await writeFile(
    join(root, file),
    `import { effectMq } from "@relkit/effect-mq/runtime";\nvoid effectMq;\n${source}`,
  );
  const { code, diagnostics } = await check(root);
  expect(code).not.toBe(0);
  expect(diagnostics).toHaveLength(1);
  expect(["RELKIT_CHECK_FAILED", "RELKIT_EVALUATOR_IMPORT_FAILED"]).toContain(
    diagnostics[0]?.code ?? "",
  );
  // Bun 1.4 names the package, and Bun 1.3 the whole import.
  expect(diagnostics[0]?.message).toContain("@relkit/effect-mq");
  expect(diagnostics[0]?.message).toContain(POSTGRES_JOBS);
}, 60_000);

test("the hint follows the Bun and Node messages and leaves other failures alone", () => {
  expect(withRemovedPackageHint("Cannot find module '@relkit/effect-mq' from '<project>'")).toBe(
    `Cannot find module '@relkit/effect-mq' from '<project>'. ${REMOVED_PACKAGES["@relkit/effect-mq"]}`,
  );
  expect(
    withRemovedPackageHint("Cannot find package '@relkit/aws' imported from /app/relkit.config.ts"),
  ).toContain("Run `relkit docker` for the image files.");
  for (const name of ["@relkit/local", "@relkit/docker", "@relkit/pulumi", "@relkit/cloudflare"])
    expect(withRemovedPackageHint(`Cannot find module '${name}/runtime' from 'x'`)).toContain(
      `${name} `,
    );
  // An application on @relkit/local learns where its channels and agent state go, not only jobs.
  expect(withRemovedPackageHint("Cannot find module '@relkit/local'\nRequire stack:")).toContain(
    "channels and agent state cache: { default: redis() } from @relkit/redis",
  );
  const unrelated = "Cannot find module '@relkit/redis' from '<project>'";
  expect(withRemovedPackageHint(unrelated)).toBe(unrelated);
  expect(withRemovedPackageHint("Unexpected =")).toBe("Unexpected =");
});

test("an unresolved driver package of a database entry is named for RELKIT_DB_DEPENDENCY", () => {
  expect(missingDatabaseDriver("Cannot find module '@relkit/mysql'\nRequire stack:")).toBe(
    "@relkit/mysql",
  );
  expect(missingDatabaseDriver("Cannot find package '@relkit/mongodb' imported from x")).toBe(
    "@relkit/mongodb",
  );
  expect(
    missingDatabaseDriver("Cannot find package '@relkit/postgres/database' imported from x"),
  ).toBe("@relkit/postgres");
  expect(missingDatabaseDriver("Cannot find module '@relkit/redis'")).toBeUndefined();
  expect(withRemovedPackageHint("Cannot find module '@relkit/drizzle'")).toContain(
    "defineDatabase",
  );
});
