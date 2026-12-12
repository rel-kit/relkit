/**
 * The sheets of the prepared email adapters (task 5.9 of add-emails-and-pdfs): one per provider under
 * `docs/specs/email-adapters/`, each with every section a contributor needs, the names design D24
 * fixes, and the guide "Author an email adapter" links to the folder.
 */
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repository = resolve(import.meta.dir, "../..");
const folder = join(repository, "docs/specs/email-adapters");

const SECTIONS = [
  "## Names",
  "## Endpoint and authentication",
  "## Fields of send",
  "## Capabilities",
  "## Limits",
  "## Known traps",
  "## Sources",
  "## Acceptance checks",
] as const;

/** The names D24 fixes for each prepared adapter. */
const SHEETS = {
  postmark: {
    factory: "postmark()",
    variables: ["POSTMARK_SERVER_TOKEN"],
    options: ["serverToken"],
  },
  sendgrid: { factory: "sendgrid()", variables: ["SENDGRID_API_KEY"], options: ["apiKey"] },
  mailgun: {
    factory: "mailgun()",
    variables: ["MAILGUN_API_KEY", "MAILGUN_DOMAIN"],
    options: ["apiKey", "domain"],
  },
  brevo: { factory: "brevo()", variables: ["BREVO_API_KEY"], options: ["apiKey"] },
} as const;

test("the folder holds one sheet each for Postmark, SendGrid, Mailgun and Brevo", () => {
  expect(readdirSync(folder).sort()).toEqual(
    Object.keys(SHEETS)
      .map((name) => `${name}.md`)
      .sort(),
  );
});

for (const [name, fixed] of Object.entries(SHEETS))
  test(`the ${name} sheet has every section, in order, and the names D24 fixes`, () => {
    const sheet = readFileSync(join(folder, `${name}.md`), "utf8");
    const positions = SECTIONS.map((section) => sheet.indexOf(`\n${section}\n`));
    expect(positions.filter((position) => position < 0)).toEqual([]);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
    expect(sheet).toContain(`\`@relkit/${name}\``);
    expect(sheet).toContain(`\`${fixed.factory}\``);
    expect(sheet).toMatch(new RegExp(`\\| Adapter id +\\| \`${name}\` +\\|`));
    for (const variable of fixed.variables) expect(sheet).toContain(`\`${variable}\``);
    for (const option of fixed.options) expect(sheet).toContain(`\`${option}\``);
    // Every capability of the contract is answered, and every source carries its date read.
    for (const capability of ["schedule", "update", "cancel", "status", "batch", "idempotency"])
      expect(sheet).toMatch(new RegExp(`\\| \`${capability}\` +\\|`));
    expect(sheet).toMatch(/## Sources\n\nAll read on \d{1,2} \w+ \d{4}\./);
    expect(sheet).toContain("email conformance suite");
  });

test("the guide Author an email adapter links to the folder of sheets", () => {
  const guide = readFileSync(
    join(repository, "apps/docs/content/docs/integrations/author-an-email-adapter.mdx"),
    "utf8",
  );
  expect(guide).toContain("docs/specs/email-adapters");
});
