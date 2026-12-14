/** Verifies `relkit add email --provider` through the public plan and apply API. */
import { expect } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import { add, project } from "./add-acceptance-fixture.js";
import { registerAddCleanup, addTest as test } from "./add-acceptance-fixture.js";

registerAddCleanup();

const read = (root: string, path: string) => readFile(join(root, path), "utf8");
const plan = (root: string, args: readonly string[]) =>
  planAdd(normalizeAddRequest([...args, "--project-root", root]));

test("--provider adds the entry, its package and its variables once", async () => {
  const root = await project("api");
  const result = await add(root, [
    "email",
    "Welcome",
    "--service",
    "hello",
    "--provider",
    "resend",
  ]);
  expect(result.installedPackages).toEqual(
    expect.arrayContaining(["@relkit/resend", "react", "react-email"]),
  );
  const config = await read(root, "relkit.config.ts");
  expect(config).toContain('import { resend } from "@relkit/resend";');
  expect(config).toMatch(/providers: \{ email: \{ default: resend\(\) \} \}/);
  const example = await read(root, ".env.example");
  expect(example).toContain("RESEND_API_KEY=");
  expect(example.match(/EMAIL_FROM=/g)).toHaveLength(1);
  expect(result.notes?.[0]).toContain("providers.email.default (resend)");

  const reused = await plan(root, ["email", "Receipt", "--service", "hello", "--provider", "ses"]);
  expect(reused.operations.map((operation) => operation.path)).toEqual([
    "src/services/hello/emails/receipt.email.ts",
    "src/templates/emails/receipt.tsx",
  ]);
  expect(reused.dependencies).toEqual({});
  expect(reused.notes?.[0]).toBe(
    "Emails use the existing email entry default (resend); the configuration is unchanged.",
  );
}, 60_000);

test("each shipped adapter adds its own factory and variables", async () => {
  for (const [provider, variables] of [
    ["usesend", ["USESEND_API_KEY"]],
    ["ses", ["SES_REGION", "SES_ACCESS_KEY_ID", "SES_SECRET_ACCESS_KEY"]],
  ] as const) {
    const root = await project("api");
    const result = await plan(root, [
      "email",
      "Welcome",
      "--service",
      "hello",
      "--provider",
      provider,
    ]);
    const config = result.operations.find((operation) => operation.path === "relkit.config.ts");
    expect(config?.content).toContain(`email: { default: ${provider}() }`);
    const example = result.operations.find((operation) => operation.path === ".env.example");
    for (const variable of variables) expect(example?.content).toContain(`${variable}=`);
    expect(Object.keys(result.dependencies)).toContain(`@relkit/${provider}`);
  }
});

test("a third-party entry under email is reused", async () => {
  const root = await project("api");
  const path = join(root, "relkit.config.ts");
  const source = await read(root, "relkit.config.ts");
  await writeFile(
    path,
    `import { acmeMail } from "relkit-acme-mail";\n${source.replace(
      "defineApp({",
      "defineApp({\n  providers: { email: acmeMail() },",
    )}`,
  );
  const result = await plan(root, [
    "email",
    "Welcome",
    "--service",
    "hello",
    "--provider",
    "resend",
  ]);
  expect(result.operations.some((operation) => operation.path === "relkit.config.ts")).toBe(false);
  expect(result.notes?.[0]).toContain("email entry email (acmeMail)");
});

test("an earlier flat providers map is moved into categories before the entry is added", async () => {
  const root = await project("api");
  const source = await read(root, "relkit.config.ts");
  await writeFile(
    join(root, "relkit.config.ts"),
    `import { inngest } from "@relkit/inngest";\n${source.replace(
      "defineApp({",
      "defineApp({\n  providers: { default: inngest() },",
    )}`,
  );
  const result = await plan(root, [
    "email",
    "Welcome",
    "--service",
    "hello",
    "--provider",
    "resend",
  ]);
  const config = result.operations.find((operation) => operation.path === "relkit.config.ts");
  expect(config?.content).toContain(
    "providers: { jobs: { default: inngest() }, email: { default: resend() } },",
  );
});

test("a flat providers map with an entry of unknown category stops the scaffold", async () => {
  const root = await project("api");
  const source = await read(root, "relkit.config.ts");
  await writeFile(
    join(root, "relkit.config.ts"),
    `import { acmeJobs } from "relkit-acme-jobs";\n${source.replace(
      "defineApp({",
      "defineApp({\n  providers: { jobs: acmeJobs() },",
    )}`,
  );
  await expect(
    plan(root, ["email", "Welcome", "--service", "hello", "--provider", "resend"]),
  ).rejects.toThrow(/the category of providers\.jobs is not known/);
});

test("an unknown provider fails before any write, lists the shipped ones and the guide", async () => {
  const root = await project("api");
  const attempt = () =>
    normalizeAddRequest(["email", "Welcome", "--provider", "mailgun", "--project-root", root]);
  expect(attempt).toThrow(expect.objectContaining({ code: ADD_FAILURE_CODES.usage }));
  expect(attempt).toThrow(
    /resend, usesend, ses.*https:\/\/relkit\.dev\/docs\/integrations\/author-an-email-adapter/,
  );
  expect(() =>
    normalizeAddRequest(["pdf", "Invoice", "--provider", "resend", "--project-root", root]),
  ).toThrow(expect.objectContaining({ code: ADD_FAILURE_CODES.usage }));
});
