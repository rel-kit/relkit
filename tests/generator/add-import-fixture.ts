/**
 * The offline fixture of the import commands' tests (design D23, Labs): an application written into
 * a temporary folder with the entries a test asks for, and a hand-written installed package,
 * `node_modules/@acme/moyasar` with its `package.json` and `dist/contract.json`, so no build and no
 * network run. `.npmrc` points the registry at a closed local port, so the provenance warning
 * fails fast, and the user's npm registry settings are cleared for the run. `run` drives the CLI in process, headless or with scripted answers.
 */
import { afterAll, afterEach, beforeAll } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ExportContract } from "relkit/services";
import { runCli } from "../../packages/cli/src/main.ts";
import type { PromptDriver } from "../../packages/cli/src/scaffolding/index.ts";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/**
 * Keeps the user's npm settings out of in-process CLI runs: the registry variables are cleared and
 * `npm_config_userconfig` names a file that does not exist, so only the project's `.npmrc` counts.
 * @returns Nothing; it registers hooks that restore the environment after the file's tests.
 */
export function isolateNpmConfig(): void {
  const saved = { ...process.env };
  beforeAll(() => {
    for (const key of Object.keys(process.env))
      if (/^npm_config_.*registry$/iu.test(key)) delete process.env[key];
    process.env["npm_config_userconfig"] = join(tmpdir(), "relkit-no-such-npmrc");
  });
  afterAll(() => {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  });
}

isolateNpmConfig();

/** The default application entries: one database, three caches and two storage entries. */
export const ENTRIES = `  database: { default: sqlite() },
  cache: { fast: redis(), slow: redis(), shared: redis() },
  storage: { uploads: s3(), archive: s3() },`;

/**
 * Writes an application and its installed package.
 * @param contracts - The package's contracts, by service name; none for a package not installed.
 * @param entries - The `defineApp` entries.
 * @param files - Extra project files, by path.
 * @returns The application's root.
 */
export async function importApp(
  contracts: Readonly<Record<string, ExportContract>> | undefined,
  entries = ENTRIES,
  files: Readonly<Record<string, string>> = {},
): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-import-"));
  roots.push(root);
  const all: Record<string, string> = {
    "package.json": JSON.stringify({
      name: "shop",
      private: true,
      type: "module",
      packageManager: "pnpm@9.0.0",
    }),
    ".npmrc": "registry=http://127.0.0.1:9/\n",
    "relkit.config.ts": `import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";
import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "shop",
  env: defineEnv({}),
${entries}
});
`,
    "src/services/shop/service.ts": `import { defineService } from "relkit/services";

export const shop = defineService({ functions: [] });
`,
    ...files,
  };
  if (contracts !== undefined) {
    all["node_modules/@acme/moyasar/package.json"] = JSON.stringify({
      name: "@acme/moyasar",
      version: "1.2.0",
    });
    all["node_modules/@acme/moyasar/dist/contract.json"] = JSON.stringify(contracts);
  }
  for (const [path, text] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

/**
 * Rewrites the installed package's contracts, as an upgrade would.
 * @param root - The application.
 * @param contracts - The new contracts.
 * @param version - The new version.
 * @returns Completion.
 */
export async function upgrade(
  root: string,
  contracts: Readonly<Record<string, ExportContract>>,
  version = "1.3.0",
): Promise<void> {
  const folder = join(root, "node_modules/@acme/moyasar");
  await writeFile(join(folder, "package.json"), JSON.stringify({ name: "@acme/moyasar", version }));
  await writeFile(join(folder, "dist/contract.json"), JSON.stringify(contracts));
}

/**
 * A contract of the hand-written package, with what a test changes.
 * @param service - The export's name.
 * @param overrides - Fields to replace.
 * @returns The contract.
 */
export function contract(
  service = "moyasar",
  overrides: Partial<ExportContract> = {},
): ExportContract {
  return {
    formatVersion: 1,
    package: { name: "@acme/moyasar", version: "1.2.0" },
    relkit: "1.0.0",
    service,
    description: "Takes card payments.",
    members: { function: [{ name: `${service}.charge`, exposure: "public" }] },
    requirements: [
      { kind: "cache", labels: ["default"] },
      { kind: "storage", labels: ["default"] },
    ],
    drivers: [],
    env: [
      { name: "MOYASAR_SECRET_KEY", type: "secret-string", sensitive: true, required: true },
      { name: "MOYASAR_REGION", type: "string", sensitive: false, required: false, default: "sa" },
    ],
    props: {
      type: "object",
      properties: { currency: { type: "string", default: "SAR" }, retries: { type: "number" } },
      required: [],
    },
    hooks: {
      getCustomer: {
        description: "Returns the customer to charge for an order.",
        required: true,
        input: {},
        output: {},
      },
      describe: { description: "Describes a payment.", required: false, input: {}, output: {} },
    },
    entities: [],
    middleware: [`${service}.verifySignature`],
    mounts: [
      { kind: "middleware", target: `${service}.verifySignature`, path: "*" },
      {
        kind: "route",
        target: `${service}.handleWebhook`,
        method: "POST",
        path: "/webhook",
        options: {},
      },
    ],
    siblings: [],
    messages: {},
    ...overrides,
  };
}

/** A question the scripted driver was asked, and what it answered. */
export interface Asked {
  readonly kind: "select" | "text" | "confirm";
  readonly message: string;
  readonly choices?: readonly string[];
}

/**
 * Runs the CLI on an application, headless or answering from a script.
 * @param root - The application.
 * @param args - The command's arguments, without `--project-root`.
 * @param answers - Answers in order; given, the run is at a terminal.
 * @returns The exit status, the output, and the questions asked.
 */
export async function run(
  root: string,
  args: readonly string[],
  answers?: readonly (string | boolean)[],
) {
  const output: string[] = [];
  const asked: Asked[] = [];
  const queue = [...(answers ?? [])];
  const next = () => {
    if (queue.length === 0) throw new Error(`No answer left for: ${asked.at(-1)?.message}`);
    return queue.shift()!;
  };
  const driver = {
    select: async (options: { message: string; options: readonly { value: string }[] }) => {
      asked.push({
        kind: "select",
        message: options.message,
        choices: options.options.map((item) => item.value),
      });
      return next();
    },
    text: async (options: { message: string; initialValue?: string }) => {
      asked.push({ kind: "text", message: options.message });
      const answer = next();
      return answer === "" ? (options.initialValue ?? "") : answer;
    },
    confirm: async (options: { message: string }) => {
      asked.push({ kind: "confirm", message: options.message });
      return next();
    },
    multiselect: async () => [],
    note: () => undefined,
    intro: () => undefined,
    outro: () => undefined,
  } as unknown as PromptDriver;
  const code = await runCli([...args, "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
    tty: answers !== undefined,
    ci: false,
    ...(answers === undefined ? {} : { promptDriver: driver }),
  });
  return { code, output: output.join("\n"), asked };
}
