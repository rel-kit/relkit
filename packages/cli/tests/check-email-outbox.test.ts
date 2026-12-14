/**
 * An application that defines an email gets one line at `relkit check` and at development
 * startup: emails go to the local outbox and are not sent, and `--send-emails` is named. It is
 * information and fails nothing. The production check fails for an email with no entry, and a
 * bucket without `storage` still fails the development check beside it.
 */
import { expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { checkProjectEffect } from "../src/commands/check.js";
import { serverProviderSource } from "../src/commands/build-server-provider.js";
import { runCli } from "../src/main.js";
import { projectCapabilitiesLayer } from "../src/services/project-capabilities.js";
import { linkEmailEngine } from "./template-project.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const CODE = "RELKIT_EMAIL_LOCAL_OUTBOX";

const MAILER = `
import { resend } from "@relkit/resend";

const mailer = resend();
`;

/**
 * Copies the minimal application and adds one email, and optionally an entry or a bucket.
 * @param options - What else the application declares.
 * @returns The project root.
 */
async function projectWithEmail(
  options: { readonly entry?: boolean; readonly bucket?: boolean } = {},
): Promise<string> {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await linkEmailEngine(root);
  await writeFile(
    join(root, "relkit.config.ts"),
    `import { defineApp, defineEnv, env as envFactory } from "relkit";
${options.entry === true ? MAILER : ""}
const env = defineEnv({ SERVICE_PORT: envFactory.port().default(3000) });
export default defineApp({
  id: "minimal-app",
  env,${options.entry === true ? "\n  providers: { email: mailer }," : ""}
});
`,
  );
  await mkdir(join(root, "src/hello/emails"), { recursive: true });
  await writeFile(
    join(root, "src/hello/emails/welcome.email.ts"),
    `import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";

export default defineEmail({
  id: "hello.welcome",
  input: s.object({ name: s.string() }),
  subject: ({ name }) => \`Welcome, \${name}\`,
  examples: { ada: { name: "Ada" } },
});
`,
  );
  await mkdir(join(root, "src/templates/emails"), { recursive: true });
  await writeFile(
    join(root, "src/templates/emails/welcome.tsx"),
    "export default function Welcome(props: { name: string }) {\n  return props.name;\n}\n",
  );
  if (options.bucket === true) {
    await mkdir(join(root, "src/hello/buckets"), { recursive: true });
    await writeFile(
      join(root, "src/hello/buckets/uploads.bucket.ts"),
      `import { defineBucket } from "relkit/buckets";

export default defineBucket({ id: "hello.uploads", visibility: "private" });
`,
    );
  }
  return root;
}

/**
 * Runs the real check pipeline.
 * @param projectRoot - Project root.
 * @param mode - Check mode; development by default.
 * @returns The check result.
 */
function check(projectRoot: string, mode?: "development" | "production") {
  return Effect.runPromise(
    checkProjectEffect({ projectRoot, ...(mode === undefined ? {} : { mode }) }).pipe(
      Effect.provide(projectCapabilitiesLayer),
    ),
  );
}

test("check passes with the outbox line for an email without an entry", async () => {
  const result = await check(await projectWithEmail());
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  const notes = result.diagnostics.filter(({ code }) => code === CODE);
  expect(notes).toHaveLength(1);
  expect(notes[0]).toMatchObject({
    severity: "info",
    message:
      "emails go to the local outbox and are not sent; relkit dev --send-emails needs an email entry in providers",
  });
  expect(notes[0]!.suggestion).toContain("providers: { email: { default: resend() } }");
});

test("check passes with the outbox line naming the entry --send-emails would use", async () => {
  const result = await check(await projectWithEmail({ entry: true }));
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  expect(result.diagnostics.filter(({ code }) => code === CODE)).toEqual([
    expect.objectContaining({
      severity: "info",
      message:
        "emails go to the local outbox and are not sent; relkit dev --send-emails sends them through providers.email",
    }),
  ]);
});

test("the production check fails for an email without an entry and names providers", async () => {
  const result = await check(await projectWithEmail(), "production");
  expect(result.ok).toBe(false);
  const failures = result.diagnostics.filter(({ severity }) => severity === "error");
  expect(failures).toEqual([
    expect.objectContaining({
      code: "RELKIT_APP_STORE_REQUIRED",
      message: expect.stringMatching(/email "hello\.welcome".*providers/u),
    }),
  ]);
  expect(result.diagnostics.some(({ code }) => code === CODE)).toBe(false);
});

test("a bucket without storage still fails the development check beside an email", async () => {
  const result = await check(await projectWithEmail({ bucket: true }));
  expect(result.ok).toBe(false);
  expect(result.diagnostics.filter(({ severity }) => severity === "error")).toEqual([
    expect.objectContaining({
      code: "RELKIT_APP_STORE_REQUIRED",
      message: expect.stringContaining('bucket "hello.uploads" needs storage'),
    }),
  ]);
  expect(result.diagnostics.some(({ code }) => code === CODE)).toBe(true);
});

test("the check command prints the line with its code, next step and docs link", async () => {
  const root = await projectWithEmail();
  const stdout: string[] = [];
  const code = await runCli(["check", "--project-root", root], {
    io: { stdout: (line) => stdout.push(line), stderr: () => undefined },
    installSignalHandlers: false,
  });
  const text = stdout.join("\n");
  expect(code, text).toBe(0);
  expect(text).toContain(CODE);
  expect(text).toContain("emails go to the local outbox and are not sent");
  expect(text).toContain("--send-emails");
  expect(text).toContain("providers: { email: { default: resend() } }");
  expect(text).toContain("relkit-email-local-outbox");
});

test("the generated server prints the line at startup in development only", () => {
  const note =
    "emails go to the local outbox and are not sent; relkit dev --send-emails needs an email entry in providers";
  const source = serverProviderSource([], undefined, [], note);
  const start = source.indexOf("const entryVariables");
  const end = source.indexOf("const providerStartup");
  const run = (environment: string) => {
    const written: Record<string, unknown>[] = [];
    const report = new Function(
      "writeRuntimeLog",
      "telemetry",
      "generationId",
      "graphHash",
      "environment",
      `${source.slice(start, end)}\nreturn reportUnsupportedTaskOptions;`,
    )(
      (record: Record<string, unknown>) => written.push(record),
      { collect: (record: unknown) => record },
      "generation-1",
      "sha256:graph",
      environment,
    ) as () => void;
    report();
    return written;
  };
  expect(run("development")).toEqual([
    expect.objectContaining({ level: "info", message: note, fields: { code: CODE } }),
  ]);
  expect(run("production")).toEqual([]);
});
