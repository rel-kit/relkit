/**
 * Runs the type fixtures with the workspace compiler, then the editor assertions: what an editor
 * suggests and reports in the authoring APIs, on TypeScript 5.9's language service and on
 * TypeScript 7's language server.
 */
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

/** Runs one step from the repository root and fails with its name when it does not exit 0. */
async function step(name: string, command: readonly string[]): Promise<void> {
  const child = Bun.spawn([...command], { cwd: root, stdout: "inherit", stderr: "inherit" });
  const exitCode = await child.exited;
  if (exitCode !== 0) throw new Error(`${name} failed with exit code ${exitCode}`);
}

await step("Type fixtures", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Type fixtures passed (public descriptor inference and boundary rejection).");

// A program whose stand-in registry declares emails, PDFs, templates and email entries.
await step("Email and PDF registry fixtures", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/registry-emails/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Email and PDF registry fixtures passed (props by id, names and entries).");

// A program with no email entry: the local outbox serves, so the client has every operation.
await step("Email outbox registry fixture", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/registry-emails-outbox/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Email outbox registry fixture passed (every operation with no email entry).");

// Programs whose stand-in registries declare push entries: one keyed `default`, and two without it.
for (const fixture of ["registry-push", "registry-push-choice"])
  await step("Push registry fixtures", [
    process.execPath,
    "x",
    "tsc",
    "-p",
    `tests/types/${fixture}/tsconfig.json`,
    "--pretty",
    "false",
  ]);
console.log("Push registry fixtures passed (connection, provider fields, broadcast).");

// A consumer that checks declarations reads this file with its own options, not this repository's.
await step("Push adapter types without exactOptionalPropertyTypes", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/inexact-optional/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Push adapter types passed without exactOptionalPropertyTypes.");

// A program whose stand-in registry declares model entries, so an agent's `connection` is checked.
await step("Agent connection registry fixture", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/registry-agent-connection/tsconfig.json",
  "--pretty",
  "false",
]);
console.log(
  "Agent connection registry fixture passed (connection, model override, earlier selector).",
);

// A program whose stand-in registry declares names, so list services check them.
await step("Name registry fixtures", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/registry-names/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Name registry fixtures passed (list services typed by Relkit.Names).");

// A program whose stand-in registry is a package's: hooks by name and the props of its export.
await step("Exported service registry fixtures", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/registry-export/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Exported service registry fixtures passed (context.hooks and context.props).");

// A project with Node's types and no Bun's, reading the published declarations (`tsc -b` emits them).
await step("Node type fixtures", [
  process.execPath,
  "x",
  "tsc",
  "-p",
  "tests/types/node/tsconfig.json",
  "--pretty",
  "false",
]);
console.log("Node type fixtures passed (types an npm or pnpm project on Node sees).");

// The language services are slow to answer while another CI job builds beside this one.
await step("Editor assertions", [process.execPath, "test", "--timeout", "60000", "./tests/editor"]);
console.log("Editor assertions passed (suggestions and errors in the authoring APIs).");
