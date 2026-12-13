/**
 * `app.emails.sent()` lists what the application sent, in send order, and the test application
 * keeps every email in memory whatever entry is configured, with the network denied.
 */
import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { runCli } from "@relkit/cli";
import { defineEnv } from "relkit/config";
import { createTestApplication, type TestApplication } from "../../src/application.js";

const repository = resolve(import.meta.dir, "../../../..");
let root = "";
let application: TestApplication | undefined;
const realFetch = globalThis.fetch;

async function write(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

beforeAll(async () => {
  root = await mkdtemp(join(repository, ".relkit-testing-emails-"));
  await cp(join(repository, "tests/compiler/fixtures/valid-minimal/src"), join(root, "src"), {
    recursive: true,
  });
  await mkdir(join(root, "node_modules"), { recursive: true });
  for (const name of ["react", "react-dom", "react-email"])
    await symlink(
      await realpath(join(repository, "packages/relkit/node_modules", name)),
      join(root, "node_modules", name),
      "dir",
    );
  await write("package.json", `{ "name": "testing-emails", "private": true, "type": "module" }\n`);
  await write(
    "relkit.config.ts",
    `import { defineApp, defineEnv } from "relkit";\nexport default defineApp({ id: "testing-emails", env: defineEnv({}) });\n`,
  );
  await write(
    "src/hello/emails/receipt.email.ts",
    `import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";
export default defineEmail({
  id: "hello.receipt",
  input: s.object({ name: s.string() }),
  subject: ({ name }) => \`Receipt for \${name}\`,
  from: "shop@example.com",
});
`,
  );
  await write(
    "src/templates/emails/receipt.tsx",
    `import { Html, Text, type TemplateProps } from "relkit/emails";
export default function Receipt(props: TemplateProps<"hello.receipt">) {
  return <Html><Text>Thanks, {props.name}</Text></Html>;
}
`,
  );
  await write(
    "src/hello/functions/hello.function.ts",
    `import { defineFunction } from "relkit";
import { s } from "relkit/schema";
import receipt from "../emails/receipt.email.js";
export default defineFunction({
  id: "hello.say-hello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  dependencies: { emails: { receipt } },
  handler: async ({ name }, context) => {
    const mail = context.emails.receipt;
    if (name === "nobody") return { message: "none" };
    if (name === "later") {
      const { id } = await mail.send({
        to: "ada@example.com",
        input: { name },
        scheduledAt: new Date("2030-01-01T00:00:00Z"),
        provider: { campaign: "spring" },
      });
      await mail.cancel(id);
      return { message: id };
    }
    const { id } = await mail.send({ to: "ada@example.com", input: { name } });
    return { message: id };
  },
});
`,
  );
  const lines: string[] = [];
  const code = await runCli(["check", "--project-root", root], {
    io: { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) },
    installSignalHandlers: false,
  });
  if (code !== 0) throw new Error(lines.join("\n"));
}, 120_000);

afterEach(async () => {
  globalThis.fetch = realFetch;
  await application?.close();
  application = undefined;
});

afterAll(async () => {
  if (root !== "") await rm(root, { recursive: true, force: true });
});

async function start(): Promise<TestApplication> {
  application = await createTestApplication({ env: defineEnv({}) }, { projectRoot: root });
  globalThis.fetch = (() => Promise.reject(new Error("network denied"))) as unknown as typeof fetch;
  return application;
}

test("one receipt sent is listed with its status", async () => {
  const app = await start();
  const response = await app.http.get("/hello/Ada");
  expect(response.status).toBe(200);
  const { message: id } = (await response.json()) as { message: string };
  const sent = await app.emails.sent();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    id,
    email: "hello.receipt",
    from: "shop@example.com",
    to: ["ada@example.com"],
    subject: "Receipt for Ada",
    text: "Thanks, Ada",
    status: "sent",
  });
});

test("nothing sent lists nothing", async () => {
  const app = await start();
  expect((await app.http.get("/hello/nobody")).status).toBe(200);
  expect(await app.emails.sent()).toEqual([]);
});

test("a scheduled and canceled email keeps scheduledAt and provider", async () => {
  const app = await start();
  expect((await app.http.get("/hello/later")).status).toBe(200);
  const sent = await app.emails.sent();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    status: "canceled",
    scheduledAt: "2030-01-01T00:00:00.000Z",
    provider: { campaign: "spring" },
  });
});
