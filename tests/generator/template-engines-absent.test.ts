/**
 * A project created from a template, with no email or PDF, carries no template settings and no
 * engine; and no prepared email adapter has a package to publish.
 */
import { expect, test } from "bun:test";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { EMAIL_PROVIDERS } from "../../packages/cli/src/scaffolding/email-providers.ts";

const repository = resolve(import.meta.dir, "../..");
const TEMPLATES = ["minimal", "api", "agent", "fullstack", "tasks"] as const;
const ENGINES = ["react", "react-email", "takumi-pdf"] as const;
const PREPARED = ["postmark", "sendgrid", "mailgun", "brevo"] as const;

const json = async (path: string) =>
  JSON.parse(await readFile(join(repository, path), "utf8")) as Record<string, unknown>;

for (const template of TEMPLATES)
  test(`the ${template} template has no jsx, no .tsx pattern and no engine`, async () => {
    const folder = `templates/default/v1/${template}`;
    const tsconfig = await readFile(join(repository, folder, "tsconfig.json"), "utf8");
    expect(tsconfig).not.toContain('"jsx"');
    expect(tsconfig).not.toContain(".tsx");
    const manifest = await json(`${folder}/package.json`);
    const declared = {
      ...(manifest.dependencies as Record<string, string> | undefined),
      ...(manifest.devDependencies as Record<string, string> | undefined),
    };
    for (const engine of ENGINES) {
      // The fullstack template's Next.js app under web/ declares React for itself.
      if (engine === "react" && template === "fullstack") continue;
      expect(declared[engine]).toBeUndefined();
    }
  });

test("relkit's engine peers are optional, so installing relkit installs none of them", async () => {
  const manifest = await json("packages/relkit/package.json");
  const meta = manifest.peerDependenciesMeta as Record<string, { optional?: boolean }>;
  for (const engine of [...ENGINES, "react-dom"]) expect(meta[engine]?.optional).toBe(true);
});

test("no prepared email adapter has a package, and the CLI table lists only shipped ones", async () => {
  const names: string[] = [];
  for (const folder of ["packages", "integrations/packages"])
    for (const entry of await readdir(join(repository, folder), { withFileTypes: true }))
      if (entry.isDirectory())
        names.push(
          String(
            (
              await json(`${folder}/${entry.name}/package.json`).catch(
                (): Record<string, unknown> => ({}),
              )
            ).name ?? "",
          ),
        );
  for (const adapter of PREPARED) {
    expect(names).not.toContain(`@relkit/${adapter}`);
    expect(EMAIL_PROVIDERS.map((row) => row.value)).not.toContain(adapter);
  }
  expect(EMAIL_PROVIDERS.map((row) => row.package)).toEqual([
    "@relkit/resend",
    "@relkit/usesend",
    "@relkit/ses",
  ]);
  for (const row of EMAIL_PROVIDERS) expect(names).toContain(row.package);
});
