/**
 * An application that defines an email and lacks the email engine fails `relkit check` and the
 * production check `relkit build` runs, naming the packages and the install command.
 */
import { expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { checkProjectEffect } from "../src/commands/check.js";
import { runCli } from "../src/main.js";
import { projectCapabilitiesLayer } from "../src/services/project-capabilities.js";
import { registerCommandCleanup } from "../../../tests/fixtures/cli/commands-core-fixture.js";
import { descriptor, template, templateProject } from "./template-project.js";

registerCommandCleanup();

const CODE = "RELKIT_EMAIL_ENGINE_MISSING";

async function project(options: {
  readonly engine: boolean;
  readonly email: boolean;
}): Promise<string> {
  const root = await templateProject();
  if (!options.engine) await rm(join(root, "node_modules"), { recursive: true, force: true });
  if (options.email) {
    await descriptor(root, "src/hello/emails/welcome.email.ts", { id: "hello.welcome" });
    await template(root, "src/templates/emails/welcome.tsx", "hello.welcome");
  }
  return root;
}

function check(projectRoot: string, mode: "development" | "production" = "development") {
  return Effect.runPromise(
    checkProjectEffect({ projectRoot, mode }).pipe(Effect.provide(projectCapabilitiesLayer)),
  );
}

test("check and the production check fail without the engine, naming packages and command", async () => {
  const root = await project({ engine: false, email: true });
  for (const mode of ["development", "production"] as const) {
    const result = await check(root, mode);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.filter(({ code }) => code === CODE)).toEqual([
      expect.objectContaining({
        severity: "error",
        message:
          "The application defines an email and react, react-dom, react-email are not installed.",
        suggestion: "Run bun add react react-dom react-email.",
      }),
    ]);
  }
  const lines: string[] = [];
  const code = await runCli(["check", "--project-root", root], {
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
    installSignalHandlers: false,
  });
  expect(code).not.toBe(0);
  expect(lines.join("\n")).toContain(CODE);
});

test("no error with the engine installed, or with no email", async () => {
  const installed = await check(await project({ engine: true, email: true }));
  expect(installed.diagnostics.some(({ code }) => code === CODE)).toBe(false);
  const noEmail = await check(await project({ engine: false, email: false }));
  expect(noEmail.diagnostics.some(({ code }) => code === CODE)).toBe(false);
});
