/**
 * `relkit dev` sends every email to the local outbox and needs none of the entry's variables;
 * `--send-emails` sends through the entry, here useSend pointed at a local HTTP stub, and fails
 * startup on a missing variable, or before start with no email entry.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { cp, mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const repository = resolve(import.meta.dir, "../../..");
const bin = join(repository, "packages/cli/src/bin.ts");
let root = "";
let requests: { authorization: string | null; path: string }[] = [];
let stub: ReturnType<typeof Bun.serve>;

async function write(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

async function link(from: string, to: string): Promise<void> {
  await mkdir(dirname(join(root, to)), { recursive: true });
  await symlink(await realpath(join(repository, from)), join(root, to), "dir");
}

type Entry = boolean | "resend" | "ses";

function config(entry: Entry): string {
  const adapters = {
    resend: "resend()",
    ses: 'ses({ region: "eu-west-1" })',
    usesend: `usesend({ url: "${stub.url.origin}" })`,
  };
  const name = typeof entry === "string" ? entry : "usesend";
  const adapter = adapters[name];
  return `import { defineApp, defineEnv } from "relkit";
${entry === false ? "" : `import { ${name} } from "@relkit/${name}";\n`}export default defineApp({
  id: "dev-send-emails",
  env: defineEnv({}),${entry === false ? "" : `\n  providers: { email: ${adapter} },`}
});
`;
}

beforeAll(async () => {
  stub = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (request) => {
      requests.push({
        authorization: request.headers.get("authorization"),
        path: new URL(request.url).pathname,
      });
      return Response.json({ emailId: `us_${requests.length}` });
    },
  });
  root = await mkdtemp(join(repository, ".relkit-dev-send-emails-"));
  await cp(join(repository, "tests/compiler/fixtures/valid-minimal/src"), join(root, "src"), {
    recursive: true,
  });
  for (const name of ["react", "react-dom", "react-email"])
    await link(`packages/relkit/node_modules/${name}`, `node_modules/${name}`);
  await link("integrations/packages/usesend", "node_modules/@relkit/usesend");
  await link("integrations/packages/resend", "node_modules/@relkit/resend");
  await link("integrations/packages/ses", "node_modules/@relkit/ses");
  await write("package.json", `{ "name": "dev-send-emails", "private": true, "type": "module" }\n`);
  await write(
    "src/hello/emails/welcome.email.ts",
    `import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";
export default defineEmail({ id: "hello.welcome", input: s.object({ name: s.string() }), subject: "Welcome", from: "shop@example.com" });
`,
  );
  await write(
    "src/templates/emails/welcome.tsx",
    `import { Html, Text, type TemplateProps } from "relkit/emails";
export default function Welcome(props: TemplateProps<"hello.welcome">) {
  return <Html><Text>Hi {props.name}</Text></Html>;
}
`,
  );
  await write(
    "src/hello/functions/hello.function.ts",
    `import { defineFunction } from "relkit";
import { s } from "relkit/schema";
import welcome from "../emails/welcome.email.js";
export default defineFunction({
  id: "hello.say-hello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  dependencies: { emails: { welcome } },
  handler: async ({ name }, context) => {
    const sent = await context.emails.welcome.send({ to: "ada@example.com", input: { name } });
    if (name !== "Cancel") return { message: sent.id };
    // An adapter with no cancel has no cancel in the types; a cast still reaches the client.
    const client = context.emails.welcome as unknown as { cancel(id: string): Promise<unknown> };
    return { message: await client.cancel(sent.id).then(() => "canceled", (error: Error) => error.message) };
  },
});
`,
  );
}, 60_000);

afterAll(async () => {
  await stub?.stop(true);
  if (root !== "") await rm(root, { recursive: true, force: true });
});

/** Runs `relkit dev` until the route answers or the output names `stop`, then stops it. */
async function dev(options: {
  flag: boolean;
  key?: string;
  entry: Entry;
  path?: string;
  stop?: string;
  command?: "dev" | "start";
}) {
  await write("relkit.config.ts", config(options.entry));
  requests = [];
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const env: Record<string, string | undefined> = {
    ...process.env,
    PORT: String(port),
    NO_COLOR: "1",
  };
  delete env.USESEND_API_KEY;
  delete env.RESEND_API_KEY;
  for (const name of ["SES_REGION", "SES_ACCESS_KEY_ID", "SES_SECRET_ACCESS_KEY"]) delete env[name];
  delete env.RELKIT_SEND_EMAILS;
  if (options.key !== undefined) env.USESEND_API_KEY = options.key;
  if (options.command === "start") {
    const build = Bun.spawnSync(["bun", bin, "build", "--project-root", root], { cwd: root, env });
    if (build.exitCode !== 0) throw new Error(build.stderr.toString());
    // The built server must render without the source tree.
    await rename(join(root, "src"), join(root, "src.moved"));
    // A deployed server runs in production, where React's JSX dev runtime exports no jsxDEV.
    env.NODE_ENV = "production";
  }
  const child = Bun.spawn(
    [
      "bun",
      bin,
      options.command ?? "dev",
      "--project-root",
      root,
      ...(options.flag ? ["--send-emails"] : []),
    ],
    {
      cwd: root,
      env,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  let output = "";
  const read = async (stream: ReadableStream<Uint8Array>) => {
    for await (const chunk of stream) output += new TextDecoder().decode(chunk);
  };
  void read(child.stdout);
  void read(child.stderr);
  let answer: string | undefined;
  for (let attempt = 0; attempt < 120 && child.exitCode === null; attempt++) {
    if (options.stop !== undefined && output.includes(options.stop)) break;
    const response = await fetch(`http://127.0.0.1:${port}${options.path ?? "/hello/Ada"}`).catch(
      () => undefined,
    );
    const text = response === undefined ? "" : await response.text();
    if (text.includes("message")) {
      answer = (JSON.parse(text) as { message: string }).message;
      break;
    }
    await Bun.sleep(500);
  }
  child.kill("SIGTERM");
  const exitCode = await child.exited;
  if (options.command === "start") await rename(join(root, "src.moved"), join(root, "src"));
  return { answer, output, exitCode };
}

test("without the flag every email goes to the outbox and the entry's key is not needed", async () => {
  const run = await dev({ flag: false, entry: true });
  expect(run.answer, run.output).toStartWith("outbox_");
  expect(requests).toEqual([]);
}, 90_000);

test("with the flag the email goes through the entry: one request to the stub", async () => {
  const run = await dev({ flag: true, key: "us_dev", entry: true });
  expect(run.answer, run.output).toBe("us_1");
  expect(requests).toEqual([{ authorization: "Bearer us_dev", path: "/api/v1/emails" }]);
}, 90_000);

test("with the flag a missing variable fails startup, naming it and the entry", async () => {
  const run = await dev({ flag: true, entry: true, stop: "USESEND_API_KEY" });
  expect(run.answer).toBeUndefined();
  expect(run.output).toContain("RELKIT_PROVIDER_ENV_MISSING");
  expect(run.output).toMatch(
    /providers\.email\s+needs\s+EMAIL_USESEND_API_KEY\s+or\s+USESEND_API_KEY/,
  );
  expect(requests).toEqual([]);
}, 90_000);

test("the flag with no email entry fails before start and names providers", async () => {
  const run = await dev({ flag: true, entry: false, stop: "RELKIT_DEV_SEND_EMAILS_NO_ENTRY" });
  expect(run.answer).toBeUndefined();
  expect(run.output).toContain("RELKIT_DEV_SEND_EMAILS_NO_ENTRY");
  expect(run.output).toContain("providers: { email: { default: resend() } }");
}, 90_000);

test("under relkit start a missing RESEND_API_KEY fails startup, naming it and the entry", async () => {
  const run = await dev({ command: "start", flag: false, entry: "resend", stop: "RESEND_API_KEY" });
  expect(run.answer).toBeUndefined();
  expect(run.output).toContain("RELKIT_PROVIDER_ENV_MISSING");
  expect(run.output).toMatch(
    /providers\.email\s+needs\s+EMAIL_RESEND_API_KEY\s+or\s+RESEND_API_KEY/,
  );
}, 180_000);

test("relkit dev --help lists --send-emails", () => {
  const help = Bun.spawnSync(["bun", bin, "dev", "--help"], { cwd: repository });
  expect(help.stdout.toString()).toContain(
    "--send-emails               Send emails through the email entry in providers instead of the local outbox",
  );
});

test("with email: ses() in the outbox, cancel through a cast fails as unsupported", async () => {
  const run = await dev({ flag: false, entry: "ses", path: "/hello/Cancel" });
  expect(run.answer, run.output).toStartWith("RELKIT_EMAIL_OPERATION_UNSUPPORTED:");
  expect(run.answer).toContain("cancel");
}, 90_000);

test("with the flag missing SES keys fail startup, naming each one and the entry", async () => {
  const run = await dev({ flag: true, entry: "ses", stop: "SES_SECRET_ACCESS_KEY" });
  expect(run.answer).toBeUndefined();
  expect(run.output).toContain("RELKIT_PROVIDER_ENV_MISSING");
  expect(run.output).toMatch(
    /providers\.email\s+needs\s+EMAIL_SES_ACCESS_KEY_ID\s+or\s+SES_ACCESS_KEY_ID,\s+EMAIL_SES_SECRET_ACCESS_KEY\s+or\s+SES_SECRET_ACCESS_KEY/,
  );
  expect(run.output).not.toContain("169.254");
}, 90_000);

test("under relkit start the built server renders the template without the source tree and sends", async () => {
  const run = await dev({ command: "start", flag: false, key: "us_prod", entry: true });
  expect(run.answer, run.output).toBe("us_1");
  expect(requests).toEqual([{ authorization: "Bearer us_prod", path: "/api/v1/emails" }]);
}, 180_000);
