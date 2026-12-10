/**
 * Checks the three independently selected Inspector steps and lean backend
 * onboarding. Deep-link tutorials must establish the standalone prerequisite;
 * installing a tool or enabling a bridge must never promise automatic UI/history.
 */
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Reads one authored guide at the native test boundary.
 * @param page - Catalog guide ID.
 * @returns Content before include expansion.
 */
function guide(page: string): string {
  return readFileSync(resolve(import.meta.dir, `../content/${page}.mdx`), "utf8");
}

test("minimal onboarding advertises a backend with explicitly optional inspection", async () => {
  const source = guide("docs/learn/installation");
  expect(source).toContain("disabled by default");
  expect(source).toContain("/docs/operate/inspector");
  expect(source).not.toContain("the Inspector runs on");
  expect(source).not.toContain("server and Inspector defaults");
});

test("local development establishes standalone setup before the first UI action", async () => {
  const source = guide("docs/learn/local-development");
  const setup = source.indexOf("/docs/operate/inspector");
  expect(setup).toBeGreaterThan(0);
  expect(setup).toBeLessThan(source.indexOf("Choose **Routes**"));
  expect(source).not.toContain("scoped background support path");
});

test("canonical Inspector setup installs the tool before configuring and launching it", async () => {
  const source = guide("docs/operate/inspector");
  const install = source.indexOf("/_snippets/generated/installations/inspector.mdx");
  expect(install).toBeGreaterThan(0);
  expect(install).toBeLessThan(source.indexOf("apps/docs/examples/inspector/config.ts"));
  expect(source).toContain("Node.js 20.9.0");
  expect(source).toContain("relkit add inspector");
  expect(source).toContain("bun run inspector");
  expect(source).toContain("--history-directory");
  expect(source).toContain("--connection-file");
});

test("event walkthrough installs Postgres before using optional Inspector views", async () => {
  expect(guide("guides/events/react-to-order-events")).toContain(
    "/_snippets/generated/installations/postgres.mdx",
  );
  expect(guide("guides/events/react-to-order-events")).toContain(
    "apps/docs/examples/events/profile.ts",
  );
  for (const page of ["guides/events/react-to-order-events", "docs/build/events/index"]) {
    expect(guide(page)).toContain("/docs/operate/inspector");
  }
});

test("core application model follows the minimal configuration without an automatic UI listener", async () => {
  const source = guide("docs/concepts/application");
  expect(source).toContain("templates/default/v1/minimal/relkit.config.ts");
  expect(source).not.toContain("separate Inspector listener");
  expect(source).toContain("/docs/integrations");
});

test("shipped skill references do not teach the retired Inspector UI port setting", async () => {
  for (const template of ["minimal", "api", "agent", "fullstack", "tasks"]) {
    const references = resolve(
      import.meta.dir,
      `../../../templates/default/v1/${template}/.agents/skills/relkit/references`,
    );
    for (const file of readdirSync(references))
      expect(readFileSync(resolve(references, file), "utf8"), `${template}/${file}`).not.toMatch(
        /inspector:\s*\{\s*port:/,
      );
    // Generated from the Inspector page, which says the UI package is separate.
    expect(readFileSync(resolve(references, "observability-apis.md"), "utf8"), template).toContain(
      "separate",
    );
  }
});
