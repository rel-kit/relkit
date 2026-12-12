/**
 * Verifies the email provider starter (`templates/email-provider-starter`) the way an author uses
 * it: packs this checkout, creates an `api` app from the packed generator, copies the starter
 * beside it with the packed RelKit versions, installs it, runs its tests (the email conformance
 * suite), type-checks, builds and packs it, then installs the packed starter into the app, adds it
 * to `providers` with one email, its template and a route that sends it, and runs `relkit check`,
 * the typecheck and a production build. Last it starts the built server and calls the route: the
 * email goes out through the starter's runtime entry, whose ids begin with `starter_`.
 *
 *   bun scripts/pack-and-smoke-email-provider-starter.ts [--artifacts <packed release directory>]
 */
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Effect } from "effect";
import { preparePackedFixture } from "./dev-readiness/packed-fixture.js";
import { readPackedManifest } from "./pack-and-smoke-create-relkit-pack.js";
import { runCommand } from "./pack-and-smoke-create-relkit-support.js";

const root = resolve(import.meta.dir, "..");
const index = process.argv.indexOf("--artifacts");
const artifacts = index === -1 ? undefined : process.argv[index + 1];
const NAME = "relkit-email-provider-starter";

await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const fixture = yield* preparePackedFixture(root, "examples", artifacts, "api");
      yield* Effect.promise(() => verifyStarter(fixture));
    }),
  ),
);

/**
 * Runs the starter and app steps against the fixture's registry.
 * @param fixture - Packed registry, its artifacts and the created api app.
 */
async function verifyStarter(fixture: {
  readonly temporary: string;
  readonly projectRoot: string;
  readonly registry: string;
  readonly artifacts: readonly { readonly name: string; readonly path: string }[];
}): Promise<void> {
  const { registry, projectRoot: app } = fixture;
  const cache = join(fixture.temporary, "email-starter-cache");
  const starter = join(fixture.temporary, NAME);
  await cp(join(root, "templates/email-provider-starter"), starter, { recursive: true });
  const versions = new Map<string, string>();
  let peers: Record<string, string> = {};
  for (const artifact of fixture.artifacts) {
    if (artifact.name !== "relkit" && artifact.name !== "@relkit/testing") continue;
    const manifest = (await readPackedManifest(artifact.path)) as {
      version?: unknown;
      peerDependencies?: Record<string, string>;
    };
    versions.set(artifact.name, String(manifest.version));
    if (artifact.name === "relkit") peers = manifest.peerDependencies ?? {};
  }
  const manifestPath = join(starter, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Record<
    string,
    Record<string, string>
  >;
  for (const field of ["peerDependencies", "devDependencies"])
    for (const name of Object.keys(manifest[field] ?? {}))
      if (versions.has(name)) manifest[field]![name] = versions.get(name)!;
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const step = async (label: string, args: string[], cwd: string) => {
    const started = Date.now();
    const output = await runCommand(args, cwd, registry, cache);
    console.log(`passed: ${label} (${Math.round((Date.now() - started) / 1000)} s)`);
    return output;
  };
  await step("starter install", ["install", "--registry", registry], starter);
  console.log((await step("starter tests", ["test"], starter)).trim());
  await step("starter typecheck", ["run", "typecheck"], starter);
  await step("starter pack", ["pm", "pack", "--destination", fixture.temporary], starter);
  const tarball = (await readdir(fixture.temporary)).find(
    (name) => name.startsWith(`${NAME}-`) && name.endsWith(".tgz"),
  );
  if (tarball === undefined) throw new Error("bun pm pack wrote no starter tarball");
  // React 19.3.1's react-dom/server does not load under Bun 1.3.10 with NODE_ENV=production ("Expected
  // CommonJS module to have a function wrapper"), so the built server cannot start. Pin the last
  // React that loads until Bun or React fixes it.
  const pinned: Record<string, string> = { react: "19.2.4", "react-dom": "19.2.4" };
  const engine = ["react", "react-dom", "react-email"].map((name) => {
    const range = pinned[name] ?? peers[name];
    if (range === undefined) throw new Error(`relkit declares no peer ${name}`);
    return `${name}@${range}`;
  });
  await step(
    "install the starter and the email engine into the api app",
    ["add", join(fixture.temporary, tarball), ...engine, "--registry", registry],
    app,
  );
  await step(
    "install the React types",
    ["add", "--dev", "@types/react@19.2.18", "--registry", registry],
    app,
  );
  await addEmail(app);
  await step("relkit check", ["x", "--no-install", "relkit", "check"], app);
  await step("app typecheck", ["run", "typecheck"], app);
  await step("relkit build", ["x", "--no-install", "relkit", "build"], app);
  const keep = process.env.RELKIT_SMOKE_KEEP;
  await sendThroughStarter(app).catch(async (error: unknown) => {
    // RELKIT_SMOKE_KEEP=<folder> keeps a copy of the app to debug a failed send.
    if (keep !== undefined) await cp(app, keep, { recursive: true, verbatimSymlinks: true });
    throw error;
  });
  console.log(
    `Email provider starter passed (relkit ${versions.get("relkit")}, @relkit/testing ${versions.get("@relkit/testing")}).`,
  );
}

/**
 * Adds the starter to `providers`, an email with its template, a function that sends it and a
 * route, and the three `tsconfig.json` settings templates need.
 * @param app - App root.
 */
async function addEmail(app: string): Promise<void> {
  const configPath = join(app, "relkit.config.ts");
  const config = await readFile(configPath, "utf8");
  const updated = config
    .replace(
      'import { defineApp } from "relkit/config";',
      `import { defineApp } from "relkit/config";\nimport { starterEmail } from "${NAME}";`,
    )
    .replace(
      "export default defineApp({\n",
      'export default defineApp({\n  providers: { email: starterEmail({ from: "Acme <hello@acme.dev>" }) },\n',
    );
  if (updated === config || !updated.includes("starterEmail({"))
    throw new Error("The api template's relkit.config.ts changed shape; update this script.");
  await writeFile(configPath, updated);
  const tsconfigPath = join(app, "tsconfig.json");
  const tsconfig = JSON.parse(await readFile(tsconfigPath, "utf8")) as {
    compilerOptions: Record<string, unknown>;
    files: string[];
    include: string[];
  };
  tsconfig.compilerOptions.jsx = "react-jsx";
  tsconfig.files.push(".relkit/generated/template-checks.ts");
  tsconfig.include.push("src/templates/**/*.tsx");
  await writeFile(tsconfigPath, `${JSON.stringify(tsconfig, null, 2)}\n`);
  const files: Record<string, string> = {
    "src/services/mail/emails/welcome.email.ts": `import { defineEmail } from "relkit/emails";
import { z } from "zod";

export default defineEmail({
  id: "mail.welcome",
  input: z.object({ name: z.string() }),
  subject: ({ name }) => \`Welcome, \${name}\`,
  examples: { ada: { name: "Ada" } },
});
`,
    "src/services/mail/functions/send-welcome.function.ts": `import { defineFunction } from "relkit/functions";
import { z } from "zod";
import welcome from "../emails/welcome.email.js";

export default defineFunction({
  input: z.object({}),
  output: z.object({ id: z.string() }),
  dependencies: { emails: { welcome } },
  handler: async (_input, context) => {
    const sent = await context.emails.welcome.send({ to: "ada@example.com", input: { name: "Ada" } });
    return { id: sent.id };
  },
});
`,
    "src/services/mail/service.ts": `import { defineService } from "relkit/services";
import sendWelcome from "@app/services/mail/functions/send-welcome.function.js";

export default defineService({ functions: { sendWelcome } });
`,
    "src/routes/welcome/route.ts": `import { defineRoute } from "relkit/routes";
import mail from "@app/services/mail/service.js";

export const GET = defineRoute({ target: mail.sendWelcome });
`,
    "src/templates/emails/welcome.tsx": `import { Html, Text, type TemplateProps } from "relkit/emails";

export default function Welcome(props: TemplateProps<"mail.welcome">) {
  return (
    <Html>
      <Text>Welcome, {props.name}</Text>
    </Html>
  );
}
`,
  };
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(app, path)), { recursive: true });
    await writeFile(join(app, path), text);
  }
}

/**
 * Starts the built server, waits for readiness and sends the email through the route.
 * @param app - App root with a production build.
 */
async function sendThroughStarter(app: string): Promise<void> {
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = probe.port ?? 0;
  await probe.stop(true);
  const server = await readFile(join(app, ".relkit/build/server/index.js"), "utf8");
  if (!server.includes(`${NAME}/runtime`))
    throw new Error("The built server does not load the starter's runtime entry.");
  const child = Bun.spawn(
    [process.execPath, "run", "--no-env-file", ".relkit/build/server/index.js"],
    {
      cwd: app,
      env: { ...process.env, NODE_ENV: "production", PORT: String(port) },
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const base = `http://127.0.0.1:${port}`;
  try {
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`The server exited with ${child.exitCode}.`);
      const ready = await fetch(`${base}/_relkit/v1/health/ready`).catch(() => undefined);
      if (ready?.status === 200) {
        const response = await fetch(`${base}/welcome`);
        const answer = (await response.json()) as { id?: unknown };
        if (
          response.status !== 200 ||
          typeof answer.id !== "string" ||
          !answer.id.startsWith("starter_")
        )
          throw new Error(`GET /welcome answered ${response.status} ${JSON.stringify(answer)}`);
        console.log(`passed: the built server sent the email through the starter (${answer.id})`);
        return;
      }
      await Bun.sleep(250);
    }
    throw new Error("The server was not ready within 60 seconds.");
  } finally {
    child.kill();
    await child.exited;
  }
}
