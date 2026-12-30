/** What a failed check keeps of the evaluator, the compiler, the configuration and the file system. */
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDiagnostic, formatDiagnostics } from "relkit/diagnostics";
import { createFailure } from "relkit/diagnostics/failure";
import { checkFailureDiagnostics, evaluatorDiagnostics } from "../../src/commands/check-support.js";
import { emitCheckResult } from "../../src/commands/check-result.js";
import { configLocation } from "../../src/commands/config-location.js";
import { compilerDiagnostics } from "../../src/compiler/project-typecheck-diagnostics.js";
import { typecheckProjectEffect } from "../../src/compiler/project-typecheck.js";
import { ConfigValidationError } from "../../src/compiler/index.js";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "relkit-evidence-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the evaluator", () => {
  it("keeps the exit status and the output of its process, without secrets", () => {
    const [diagnostic] = evaluatorDiagnostics([
      {
        code: "RELKIT_EVALUATOR_PROTOCOL_INVALID",
        message: "Evaluator exited without a valid versioned response frame.",
        exitCode: 3,
        stdout: "connecting postgres://app:hunter2@db/app\n",
        stderr: "Killed\n",
      },
    ]);
    const text = formatDiagnostics([diagnostic!]);

    expect(diagnostic?.causes?.[0]?.found).toBe("exit code 3");
    expect(text).toContain("output of your application:");
    expect(text).toContain("Killed");
    expect(text).not.toContain("hunter2");
    // The cause repeats the finding, so it prints once.
    expect(text.match(/versioned response frame/gu)).toHaveLength(1);
  });

  it("does not repeat the shared output under a file that failed to load", () => {
    const [diagnostic] = evaluatorDiagnostics([
      {
        code: "RELKIT_EVALUATOR_IMPORT_FAILED",
        message: "boom",
        module: "src/a.ts",
        stdout: "hello",
      },
    ]);

    expect(diagnostic?.causes).toBeUndefined();
  });
});

describe("the compiler", () => {
  it("prints why it could not run under its own label", () => {
    const [diagnostic] = compilerDiagnostics(
      { kind: "failed", exitCode: 134, output: "dyld: Library not loaded" },
      root,
      root,
    );

    expect(diagnostic?.message).toBe(
      "The TypeScript compiler exited with code 134 without reporting diagnostics.",
    );
    expect(formatDiagnostics([diagnostic!])).toContain(
      "output of TypeScript:\ndyld: Library not loaded",
    );
  });

  it("says that RelKit's own found the errors of a project that has none", async () => {
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ files: ["a.ts"] }));
    const check = async (source: string) => {
      writeFileSync(join(root, "a.ts"), source);
      const diagnostics = await Effect.runPromise(typecheckProjectEffect(root));

      return diagnostics.map(({ code, severity }) => [code, severity]);
    };

    expect(await check("export const a = 1;\n")).toEqual([]);
    expect(await check('export const a: number = "";\n')).toEqual([
      ["TS2322", "error"],
      ["RELKIT_TYPESCRIPT_MISSING", "warning"],
    ]);
  });
});

describe("the configuration", () => {
  const source = `// port and server are explained here
import { defineApp } from "relkit";

export default defineApp({
  server: {
    apiDocs: { ui: "swagger" },
  },
  inspector,
});
`;

  it("locates the setting itself, not the first line with its name", () => {
    expect(configLocation(source, "server.apiDocs.ui")).toEqual({ line: 6, column: 16 });
    expect(configLocation(source, "server.port")).toEqual({ line: 5, column: 3 });
    expect(configLocation(source, "inspector.port")).toEqual({ line: 8, column: 3 });
    expect(configLocation(source, "projectRoot")).toEqual({ line: 4, column: 16 });
    expect(configLocation("", "server")).toEqual({ line: 1, column: 1 });
  });

  it("reports the issue alone, without an example of something else", async () => {
    const path = join(root, "relkit.config.ts");
    writeFileSync(path, source);
    const error = new ConfigValidationError([
      {
        code: "RELKIT_CONFIG_APPLICATION_BEHAVIOR",
        path: "server.apiDocs.ui",
        message: "server.apiDocs.ui must be scalar or false.",
      },
    ]);
    const [diagnostic] = await checkFailureDiagnostics(error, root, path);

    expect(diagnostic).toMatchObject({
      message: "server.apiDocs.ui must be scalar or false.",
      file: "relkit.config.ts",
      line: 6,
    });
  });
});

describe("the file system", () => {
  it("keeps what a native error found under the failed check", async () => {
    const error = Object.assign(new Error(`EACCES: denied, open '${root}/x'`), {
      code: "EACCES",
      syscall: "open",
      path: `${root}/x`,
    });
    const [diagnostic] = await checkFailureDiagnostics(error, root, join(root, "relkit.config.ts"));

    expect(diagnostic?.code).toBe("RELKIT_CHECK_FAILED");
    expect(diagnostic?.causes?.[0]?.found).toBe("EACCES");
    expect(JSON.stringify(diagnostic)).not.toContain(root);
  });

  it("writes diagnostics.json without secrets and leaves type errors as they are", async () => {
    const message = "Type '{ password: string; }' is not assignable to type 'number'.";
    const result = await emitCheckResult(root, root, [
      createDiagnostic({
        code: "RELKIT_CHECK_FAILED",
        severity: "error",
        message: "connect postgres://app:hunter2@db/app failed",
      }),
      createDiagnostic({ code: "TS2322", severity: "error", message }),
      createDiagnostic({
        code: "TS2322",
        severity: "error",
        message: `Type '"postgres://app:hunter2@db/app"' is not assignable to type '"x"'.`,
      }),
    ]);
    const written = readFileSync(join(root, "diagnostics.json"), "utf8");

    expect(written).not.toContain("hunter2");
    expect(written).toContain("***@db/app\\\"' is not assignable");
    expect(JSON.stringify(result)).not.toContain("hunter2");
    expect(written).toContain(message);
  });

  it("writes diagnostics.json without the path of the project, wherever a cause names it", async () => {
    const nested = createFailure({ code: "RELKIT_B", message: `at ${root}/src/b.ts:1:1` });
    await emitCheckResult(root, root, [
      createDiagnostic({
        code: "RELKIT_CHECK_FAILED",
        severity: "error",
        message: "No.",
        causes: [
          createFailure({
            code: "RELKIT_A",
            message: "No.",
            found: root,
            output: { source: "TypeScript", text: `at ${realpathSync(root)}/src/a.ts:2:18` },
            causes: [nested],
          }),
        ],
      }),
    ]);
    const written = readFileSync(join(root, "diagnostics.json"), "utf8");

    expect(written).toContain("at src/a.ts:2:18");
    expect(written).toContain("at src/b.ts:1:1");
    expect(written).not.toContain(root);
  });

  it("names the missing driver and keeps the error of the import", async () => {
    const error = new Error("Cannot find module '@relkit/mysql' from 'relkit.config.ts'");
    const [diagnostic] = await checkFailureDiagnostics(error, root, join(root, "relkit.config.ts"));

    expect(diagnostic?.code).toBe("RELKIT_DB_DEPENDENCY");
    expect(diagnostic?.causes?.[0]?.message).toBe(error.message);
  });

  it("keeps the reason diagnostics.json could not be written", async () => {
    writeFileSync(join(root, "file"), "");
    const result = await emitCheckResult(root, join(root, "file"), [
      createDiagnostic({ code: "RELKIT_CHECK_FAILED", severity: "error", message: "No." }),
    ]);
    const failed = result.diagnostics.find(({ code }) => code === "RELKIT_ARTIFACT_WRITE_FAILED");

    expect(failed?.causes?.[0]?.found).toMatch(/^E[A-Z]+$/u);
    expect(JSON.stringify(failed)).not.toContain(root);
  });
});
