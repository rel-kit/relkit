/**
 * The sheets of the prepared push adapters (task 3.6 of add-notifications): Novu and Web Push under
 * `docs/specs/push-adapters/`, each with every section a contributor needs, and linked by the guide.
 */
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { PushAbilities } from "relkit/notifications/provider";

const repository = resolve(import.meta.dir, "../../..");
const folder = join(repository, "docs/specs/push-adapters");

const SECTIONS = [
  "## Names",
  "## Contract additions",
  "## Endpoint and authentication",
  "## Fields of send",
  "## Capabilities",
  "## Limits",
  "## Known traps",
  "## Sources",
  "## Acceptance checks",
] as const;

/** Every ability of the contract: a new one fails the type check here until the sheets answer it. */
const ABILITIES = Object.keys({
  audiences: true,
  groups: true,
  languages: true,
  cancel: true,
  forget: true,
  identity: true,
} satisfies Record<keyof Omit<PushAbilities, "ownedFields">, true>);

test("the folder holds one sheet each for Novu and Web Push", () => {
  expect(readdirSync(folder).sort()).toEqual(["novu.md", "web-push.md"]);
});

for (const name of ["novu", "web-push"])
  test(`the ${name} sheet has every section, in order, and answers every ability`, () => {
    const sheet = readFileSync(join(folder, `${name}.md`), "utf8");
    const positions = SECTIONS.map((section) => sheet.indexOf(`\n${section}\n`));
    expect(positions.filter((position) => position < 0)).toEqual([]);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
    for (const ability of ABILITIES)
      expect(sheet).toMatch(new RegExp(`\\| \`${ability}\` +\\|`, "u"));
    expect(sheet).toMatch(/## Sources\n\nAll read on \d{1,2} \w+ \d{4}\./u);
    expect(sheet).toContain("push conformance suite");
  });

test("the guide Author a push adapter links to the folder of sheets", () => {
  const guide = readFileSync(
    join(repository, "apps/docs/content/docs/integrations/author-a-push-adapter.mdx"),
    "utf8",
  );
  expect(guide).toContain("docs/specs/push-adapters");
});
