/** Long output is cut to its end, with a way to see all of it; `--verbose` prints it whole. */
import { createFailure } from "relkit/diagnostics/failure";
import { expect, test } from "vitest";
import { runCli } from "../../src/main.js";

const lines = Array.from({ length: 200 }, (_, index) => `line ${index + 1}`);

async function failing(argv: readonly string[]) {
  const stderr: string[] = [];
  const failure = createFailure({
    code: "RELKIT_CREATE_INSTALL_FAILED",
    message: "install failed with exit code 1.",
    output: { source: "bun install", text: lines.join("\n") },
  });
  await runCli(argv, {
    io: { stdout: () => undefined, stderr: (line) => stderr.push(line) },
    installSignalHandlers: false,
    form: { terminal: true, color: false, columns: 80 },
    loadCreateRelkit: async () => ({
      normalizeCreateOptions: () => ({ name: "demo" }),
      generateProject: async () => {
        throw Object.assign(new Error(failure.message), {
          code: failure.code,
          exitCode: 1,
          failure,
        });
      },
    }),
  });

  return stderr.join("\n");
}

test("a long output keeps its end and names --verbose", async () => {
  const text = await failing(["create", "demo"]);
  expect(text).toContain("line 200");
  expect(text).not.toMatch(/line 1$/mu);
  expect(text).toContain("--verbose");
});

test("--verbose prints the output whole", async () => {
  expect(await failing(["create", "demo", "--verbose"])).toMatch(/line 1$/mu);
});
