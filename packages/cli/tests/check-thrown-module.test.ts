/**
 * A module that throws while it is evaluated is reported by `relkit check` with its own error at
 * every candidate that reaches it. Bun resolves the second import of such a module as if it had
 * loaded, which ended the evaluator without an answer (RELKIT_EVALUATOR_PROTOCOL_INVALID).
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../src/main.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

test("check on Bun reports the error of a throwing module that two routes reach", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  // Candidates are evaluated in path order: the routes import the service before it is one itself.
  const service = join(root, "src/services/hello");
  await mkdir(join(root, "src/services"), { recursive: true });
  await rename(join(root, "src/hello"), service);
  const path = join(service, "functions/hello.function.ts");
  const source = await readFile(path, "utf8");
  await writeFile(
    path,
    source.replace("const hello =", 'throw new Error("the real cause");\nconst hello ='),
  );
  await rm(join(root, "src/routes/hello"), { recursive: true });
  for (const name of ["first", "second"]) {
    await mkdir(join(root, "src/routes", name), { recursive: true });
    await writeFile(
      join(root, "src/routes", name, "route.ts"),
      `import { defineRoute } from "relkit";
import hello from "../../services/hello/service.js";

export const GET = defineRoute({ id: "${name}.route", handler: () => Response.json(hello) });
`,
    );
  }
  const stdout: string[] = [];
  const code = await runCli(["--json", "check", "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (entry) => stdout.push(entry), stderr: () => undefined },
  });
  expect(code).not.toBe(0);
  const diagnostics = JSON.parse(stdout.join("\n")).diagnostics as {
    code: string;
    message: string;
    file?: string;
  }[];
  expect(diagnostics.map((entry) => entry.code)).not.toContain("RELKIT_EVALUATOR_PROTOCOL_INVALID");
  expect(diagnostics.some((entry) => entry.message.includes("the real cause"))).toBe(true);
  expect(diagnostics.every((entry) => entry.file !== undefined)).toBe(true);
}, 60_000);
