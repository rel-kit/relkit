/**
 * Verifies `relkit add email`, `relkit add pdf` and `relkit add pdf-block` the way an application
 * uses them: packs this checkout with the three email adapters, creates a project from each of the
 * five templates and checks it carries no template setting and no engine, then runs the commands
 * from the installed CLI. The api project takes a first email with `--provider resend`, a second
 * email, a PDF and the invoice-minimal block, with `relkit check` and the typecheck after each; a
 * wrong prop must fail the typecheck. Other projects take useSend, SES, a failed install and an
 * unknown adapter, and the fullstack project keeps its React versions.
 *
 *   bun scripts/pack-and-smoke-add-templates.ts [--artifacts <packed release directory>]
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { runCommand } from "./pack-and-smoke-create-relkit-support.js";
import { createPackedProject } from "./dev-readiness/packed-fixture.js";
import { preparePackedFixture } from "./dev-readiness/packed-fixture.js";
import {
  assertNoEngine,
  expectFailure,
  read,
  snapshot,
  type Step,
} from "./pack-and-smoke-add-templates-support.js";

const root = resolve(import.meta.dir, "..");
const index = process.argv.indexOf("--artifacts");
const artifacts = index === -1 ? undefined : process.argv[index + 1];
const ADAPTERS = ["@relkit/resend", "@relkit/usesend", "@relkit/ses"];

await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const fixture = yield* preparePackedFixture(root, "examples", artifacts, "api", ADAPTERS);
      const cache = join(fixture.temporary, "add-templates-cache");
      const step: Step = async (label, args, cwd, registry = fixture.registry) => {
        const started = Date.now();
        const output = await runCommand(args, cwd, registry, cache);
        console.log(`passed: ${label} (${Math.round((Date.now() - started) / 1000)} s)`);
        return output;
      };
      const projects = new Map<string, string>([["api", fixture.projectRoot]]);
      for (const template of ["minimal", "agent", "fullstack", "tasks"])
        projects.set(
          template,
          yield* createPackedProject(
            fixture.temporary,
            fixture.registry,
            `add-${template}`,
            "examples",
            template,
          ),
        );
      yield* Effect.promise(async () => {
        for (const [template, project] of projects) await assertNoEngine(template, project);
        console.log("passed: no template has jsx, a .tsx pattern or an engine (7.7)");
        await apiProject(step, projects.get("api")!);
        await otherAdapters(step, projects);
        await fullstackProject(step, projects.get("fullstack")!);
      });
    }),
  ),
);
console.log("relkit add email, pdf and pdf-block passed from the packed CLI.");

/**
 * Builds the arguments that run the installed CLI.
 * @param args - The CLI's arguments.
 * @returns Bun's arguments.
 */
function relkit(...args: string[]): string[] {
  return ["x", "--no-install", "relkit", ...args];
}

/**
 * Runs the email, PDF and block commands in the api project.
 * @param step - Runs one command against the packed registry.
 * @param app - The project.
 */
async function apiProject(step: Step, app: string): Promise<void> {
  await step(
    "add email with resend",
    relkit("add", "email", "welcome", "--service", "hello", "--provider", "resend"),
    app,
  );
  const config = await read(app, "relkit.config.ts");
  if (!config.includes("resend()")) throw new Error("relkit.config.ts has no resend() entry.");
  if (!(await read(app, ".env.example")).includes("RESEND_API_KEY="))
    throw new Error(".env.example lacks RESEND_API_KEY.");
  const checked = await step("relkit check after the first email", relkit("check"), app);
  if (/warning/i.test(checked)) throw new Error(`relkit check warned:\n${checked}`);
  await step("typecheck after the first email", ["run", "typecheck"], app);
  const template = join(app, "src/templates/emails/welcome.tsx");
  const source = await readFile(template, "utf8");
  await writeFile(template, source.replace("props.name", "props.nmae"));
  await expectFailure(step, "typecheck with a wrong prop", ["run", "typecheck"], app, "nmae");
  await writeFile(template, source);
  const before = await snapshot(app, ["package.json", "tsconfig.json", "relkit.config.ts"]);
  const reuse = await step(
    "add a second email",
    relkit("add", "email", "goodbye", "--service", "hello", "--provider", "ses"),
    app,
  );
  if (!reuse.includes("providers.email")) throw new Error(`No reuse note:\n${reuse}`);
  if ((await snapshot(app, ["package.json", "tsconfig.json", "relkit.config.ts"])) !== before)
    throw new Error("The second email changed package.json, tsconfig.json or relkit.config.ts.");
  await step("typecheck after the second email", ["run", "typecheck"], app);
  const emailEngines = JSON.parse(await read(app, "package.json")) as {
    dependencies: Record<string, string>;
  };
  await step("add pdf", relkit("add", "pdf", "invoice", "--service", "orders"), app);
  const after = JSON.parse(await read(app, "package.json")) as {
    dependencies: Record<string, string>;
  };
  const added = Object.keys(after.dependencies).filter(
    (name) => !(name in emailEngines.dependencies),
  );
  if (added.join() !== "takumi-pdf") throw new Error(`The PDF added ${added.join(", ")}.`);
  await step("relkit check after the PDF", relkit("check"), app);
  await step("typecheck after the PDF", ["run", "typecheck"], app);
  await step("add pdf-block invoice-minimal", relkit("add", "pdf-block", "invoice-minimal"), app);
  await step("typecheck after the block", ["run", "typecheck"], app);
  await step("relkit check after the block", relkit("check"), app);
  const tsconfig = await read(app, "tsconfig.json");
  if (/"src\/\*\*\/\*\.tsx"/.test(tsconfig))
    throw new Error("tsconfig.json covers .tsx outside src/templates.");
}

/**
 * Adds a first email with useSend and with SES, an install against an unreachable registry, and an
 * unknown adapter.
 * @param step - Runs one command against the packed registry.
 * @param projects - The created projects by template.
 */
async function otherAdapters(step: Step, projects: ReadonlyMap<string, string>): Promise<void> {
  for (const [template, provider, factory] of [
    ["minimal", "usesend", "usesend()"],
    ["tasks", "ses", "ses()"],
  ] as const) {
    const app = projects.get(template)!;
    const service = (await readdir(join(app, "src/services")))[0]!;
    await step(
      `add email with ${provider}`,
      relkit("add", "email", "welcome", "--service", service, "--provider", provider),
      app,
    );
    if (!(await read(app, "relkit.config.ts")).includes(factory))
      throw new Error(`relkit.config.ts has no ${factory} entry.`);
    await step(`relkit check after ${provider}`, relkit("check"), app);
    await step(`typecheck after ${provider}`, ["run", "typecheck"], app);
  }
  const agent = projects.get("agent")!;
  const files = ["package.json", "tsconfig.json", "relkit.config.ts", ".env.example"];
  const before = await snapshot(agent, files);
  const mailgun = await expectFailure(
    step,
    "add email with mailgun",
    relkit("add", "email", "welcome", "--service", "hello", "--provider", "mailgun"),
    agent,
    "resend, usesend, ses",
  );
  if (!mailgun.includes("author-an-email-adapter")) throw new Error(`No guide link:\n${mailgun}`);
  await expectFailure(
    step,
    "add pdf with an unreachable registry",
    relkit("add", "pdf", "invoice", "--service", "hello"),
    agent,
    "RELKIT_ADD_INSTALLATION_FAILED",
    "http://127.0.0.1:9",
  );
  if ((await snapshot(agent, files)) !== before)
    throw new Error("A failed add changed the project.");
  for (const path of ["src/templates", "src/services/hello/pdfs", "src/services/hello/emails"])
    if (
      await readdir(join(agent, path)).then(
        () => true,
        () => false,
      )
    )
      throw new Error(`A failed add left ${path}.`);
  console.log("passed: an unknown adapter and a failed install left the agent project unchanged");
}

/**
 * Adds a first email to the fullstack project: React keeps its versions and both typechecks pass.
 * @param step - Runs one command against the packed registry.
 * @param app - The project.
 */
async function fullstackProject(step: Step, app: string): Promise<void> {
  const versions = (manifest: string) => {
    const parsed = JSON.parse(manifest) as Record<string, Record<string, string>>;
    return `${parsed.dependencies?.react} ${parsed.devDependencies?.["@types/react"]}`;
  };
  const before = versions(await read(app, "package.json"));
  await step(
    "add email in fullstack",
    relkit("add", "email", "welcome", "--service", "hello"),
    app,
  );
  const after = versions(await read(app, "package.json"));
  if (after !== before) throw new Error(`React changed from ${before} to ${after}.`);
  await step("fullstack typecheck, root and web", ["run", "typecheck"], app);
}
