/**
 * One PDF renders the same pages under `relkit dev` and from `relkit build` under `relkit start`,
 * on Bun and with `--runtime node` on Node, without the source tree: the build keeps takumi-pdf
 * external, lists it at the pin in its package.json, and carries the default font, the
 * application's font and an image beside the server. An application without a PDF leaves
 * takumi-pdf out of both.
 */
import { diagnosticCode } from "relkit/diagnostics/codes";
import { afterAll, beforeAll, expect, test } from "bun:test";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { readPdfSummary, type PdfSummary } from "./pdf-read.js";

const repository = resolve(import.meta.dir, "../../..");
const bin = join(repository, "packages/cli/src/bin.ts");
const fixtures = join(repository, "packages/relkit/tests/pdfs/fixtures");
let root = "";

async function write(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

const FUNCTION = `import { defineFunction } from "relkit";
import { s } from "relkit/schema";
import invoice from "../pdfs/invoice.pdf.js";

export default defineFunction({
  id: "hello.say-hello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  dependencies: { pdfs: { invoice } },
  handler: async ({ name }, context) => {
    const pdf = await context.pdfs.invoice.render({ name, lines: 30 });
    const bytes = Buffer.from(pdf.bytes).toString("base64");
    return { message: JSON.stringify({ filename: pdf.filename, type: pdf.contentType, bytes }) };
  },
});
`;

const TEMPLATE = `import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";

export default function Invoice({ name, lines }: TemplateProps<"hello.invoice">) {
  return (
    <div tw="flex flex-col p-10">
      <span style={{ fontFamily: "Inter Display" }}>Invoice for {name}</span>
      <img src="images/dot.png" width={20} height={20} />
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} tw="h-10">Line {index + 1}</div>
      ))}
    </div>
  );
}

export function Footer({ name }: TemplateProps<"hello.invoice">) {
  return (
    <span tw="text-xs">
      {name} page <PageNumber /> of <TotalPages />
    </span>
  );
}
`;

beforeAll(async () => {
  root = await mkdtemp(join(repository, ".relkit-pdf-build-start-"));
  await cp(join(repository, "tests/compiler/fixtures/valid-minimal/src"), join(root, "src"), {
    recursive: true,
  });
  await mkdir(join(root, "node_modules"), { recursive: true });
  for (const name of ["react", "react-dom", "takumi-pdf"])
    await symlink(
      await realpath(join(repository, "packages/relkit/node_modules", name)),
      join(root, "node_modules", name),
      "dir",
    );
  await write("package.json", `{ "name": "pdf-build-start", "private": true, "type": "module" }\n`);
  await write(
    "relkit.config.ts",
    `import { defineApp, defineEnv } from "relkit";\nexport default defineApp({ id: "pdf-build-start", env: defineEnv({}) });\n`,
  );
  await write(
    "src/hello/pdfs/invoice.pdf.ts",
    `import { definePdf } from "relkit/pdfs";
import { s } from "relkit/schema";
export default definePdf({
  id: "hello.invoice",
  input: s.object({ name: s.string(), lines: s.number() }),
  size: "a4",
  filename: ({ name }) => \`invoice-\${name}.pdf\`,
});
`,
  );
  await write("src/templates/pdfs/invoice.tsx", TEMPLATE);
  await mkdir(join(root, "src/templates/pdfs/fonts"), { recursive: true });
  await cp(
    join(fixtures, "fonts/InterDisplay-Regular.woff2"),
    join(root, "src/templates/pdfs/fonts/InterDisplay-Regular.woff2"),
  );
  await mkdir(join(root, "src/templates/pdfs/images"), { recursive: true });
  await cp(join(fixtures, "images/dot.png"), join(root, "src/templates/pdfs/images/dot.png"));
  await write("src/hello/functions/hello.function.ts", FUNCTION);
}, 60_000);

afterAll(async () => {
  if (root !== "") await rm(root, { recursive: true, force: true });
});

interface Rendered extends PdfSummary {
  readonly filename: string;
  readonly type: string;
}

/** Runs `relkit dev`, or builds and runs `relkit start` without the source tree, and renders once. */
async function render(command: "dev" | "start", runtime: "bun" | "node" = "bun") {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const env: Record<string, string | undefined> = {
    ...process.env,
    PORT: String(port),
    NO_COLOR: "1",
  };
  if (command === "start") {
    const build = Bun.spawnSync(
      [
        "bun",
        bin,
        "build",
        "--project-root",
        root,
        ...(runtime === "node" ? ["--runtime", "node"] : []),
      ],
      { cwd: root, env },
    );
    if (build.exitCode !== 0) throw new Error(build.stderr.toString() || build.stdout.toString());
    await rename(join(root, "src"), join(root, "src.moved"));
    env.NODE_ENV = "production";
  }
  const child = Bun.spawn(["bun", bin, command, "--project-root", root], {
    cwd: root,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  let output = "";
  const read = async (stream: ReadableStream<Uint8Array>) => {
    for await (const chunk of stream) output += new TextDecoder().decode(chunk);
  };
  void read(child.stdout);
  void read(child.stderr);
  let answer: Rendered | undefined;
  for (let attempt = 0; attempt < 120 && child.exitCode === null; attempt++) {
    const response = await fetch(`http://127.0.0.1:${port}/hello/Ada`).catch(() => undefined);
    const text = response === undefined ? "" : await response.text();
    if (text.includes("message")) {
      const { bytes, ...rest } = JSON.parse((JSON.parse(text) as { message: string }).message) as {
        filename: string;
        type: string;
        bytes: string;
      };
      answer = { ...rest, ...(await readPdfSummary(bytes)) };
      break;
    }
    await Bun.sleep(500);
  }
  child.kill("SIGTERM");
  await child.exited;
  if (command === "start") await rename(join(root, "src.moved"), join(root, "src"));
  return { answer, output };
}

/** Two A4 pages: the title and lines in Inter Display and Inter, the footer on each page. */
const EXPECTED: Rendered = {
  filename: "invoice-Ada.pdf",
  type: "application/pdf",
  pages: [1, 2].map((page) => ({
    width: 595,
    height: 842,
    text: expect.stringContaining(`Ada page ${page} of 2`),
  })),
  fonts: ["Inter-Regular", "InterDisplay-Regular"],
};
/** The first render, which every later one must match exactly. */
let first: Rendered | undefined;

test("relkit dev renders the PDF with the default and the application font", async () => {
  const run = await render("dev");
  expect(run.answer, run.output).toEqual(EXPECTED);
  expect(run.answer?.pages[0]?.text).toContain("Invoice for Ada");
  expect(run.answer?.pages[1]?.text).toContain("Line 30");
  first = run.answer;
}, 90_000);

test("relkit build on Bun lists takumi-pdf at the pin, and relkit start renders the same pages", async () => {
  const run = await render("start");
  expect(run.answer, run.output).toEqual(first!);
  const manifest = JSON.parse(await readFile(join(root, ".relkit/build/package.json"), "utf8"));
  expect(manifest.dependencies).toEqual({ "takumi-pdf": "0.22.2" });
  const server = await readFile(join(root, ".relkit/build/server/index.js"), "utf8");
  expect(server).not.toContain("takumi_pdf_wasm_bg.wasm");
  // A server prints the advice its errors carry; the code catalog stays in the CLI.
  expect(server).not.toContain(diagnosticCode("RELKIT_DB_DEPENDENCY")!.happened);
  expect(server).not.toContain(diagnosticCode("RELKIT_PDF_ENGINE_MISSING")!.happened);
  for (const file of [
    "fonts/Inter-Regular.woff2",
    "fonts/Inter-Bold.woff2",
    "assets/fonts/InterDisplay-Regular.woff2",
    "assets/images/dot.png",
  ])
    expect(await Bun.file(join(root, ".relkit/build/pdfs", file)).exists()).toBe(true);
  expect(await Bun.file(join(root, ".relkit/build/pdfs/assets/invoice.tsx")).exists()).toBe(false);
}, 120_000);

test("relkit build --runtime node starts on Node and renders the same pages", async () => {
  const run = await render("start", "node");
  expect(run.answer, run.output).toEqual(first!);
}, 120_000);

/**
 * Builds, then starts with takumi-pdf missing or at another version.
 * @param version - The version to install in place of the pinned one, or none to remove it.
 * @returns The exit code and output of `relkit start`.
 */
async function startWithEngine(version: string | undefined) {
  const build = Bun.spawnSync(["bun", bin, "build", "--project-root", root], { cwd: root });
  expect(build.exitCode, build.stderr.toString()).toBe(0);
  const linked = join(root, "node_modules/takumi-pdf");
  await rename(linked, join(root, "takumi-pdf.linked"));
  if (version !== undefined) {
    await mkdir(linked, { recursive: true });
    const manifest = { name: "takumi-pdf", version, type: "module", main: "index.js" };
    await writeFile(join(linked, "package.json"), JSON.stringify(manifest));
    await writeFile(join(linked, "index.js"), "export {};\n");
  }
  try {
    const port = 20_000 + Math.floor(Math.random() * 20_000);
    const child = Bun.spawn(["bun", bin, "start", "--project-root", root], {
      cwd: root,
      env: { ...process.env, PORT: String(port), NO_COLOR: "1", NODE_ENV: "production" },
      stdout: "pipe",
      stderr: "pipe",
    });
    const timer = setTimeout(() => child.kill("SIGTERM"), 30_000);
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    clearTimeout(timer);
    return { code, output: out + err };
  } finally {
    await rm(linked, { recursive: true, force: true });
    await rename(join(root, "takumi-pdf.linked"), linked);
  }
}

test("relkit start refuses another takumi-pdf version, naming both", async () => {
  const { code, output } = await startWithEngine("0.21.0");
  expect(code, output).not.toBe(0);
  expect(output).toContain("RELKIT_PDF_ENGINE_MISSING");
  expect(output).toContain("takumi-pdf 0.21.0 is installed");
  expect(output).toContain("takumi-pdf 0.22.2 only");
}, 120_000);

test("relkit start refuses a missing takumi-pdf, naming the supported version", async () => {
  const { code, output } = await startWithEngine(undefined);
  expect(code, output).not.toBe(0);
  expect(output).toContain("RELKIT_PDF_ENGINE_MISSING");
  expect(output).toContain("takumi-pdf is not installed");
  expect(output).toContain("takumi-pdf 0.22.2");
}, 120_000);

test("an application without a PDF keeps takumi-pdf out of the bundle and the package.json", async () => {
  const fixture = join(repository, "tests/compiler/fixtures/valid-minimal/src/hello/functions");
  await rename(join(root, "src/hello/pdfs"), join(root, "pdfs.moved"));
  await rename(join(root, "src/templates"), join(root, "templates.moved"));
  await cp(join(fixture, "hello.function.ts"), join(root, "src/hello/functions/hello.function.ts"));
  try {
    const build = Bun.spawnSync(["bun", bin, "build", "--project-root", root], { cwd: root });
    expect(build.exitCode, build.stderr.toString() || build.stdout.toString()).toBe(0);
    const manifest = JSON.parse(await readFile(join(root, ".relkit/build/package.json"), "utf8"));
    expect(manifest.dependencies ?? {}).not.toHaveProperty("takumi-pdf");
    const server = await readFile(join(root, ".relkit/build/server/index.js"), "utf8");
    // No import of the engine and none of its code: only the error catalog names it.
    expect(server).not.toMatch(/import\(\s*"takumi-pdf/u);
    expect(server).not.toMatch(/from\s*"takumi-pdf/u);
    expect(server).not.toContain("PdfRenderer");
    expect(
      await Bun.file(join(root, ".relkit/build/pdfs/fonts/Inter-Regular.woff2")).exists(),
    ).toBe(false);
  } finally {
    await rename(join(root, "pdfs.moved"), join(root, "src/hello/pdfs"));
    await rename(join(root, "templates.moved"), join(root, "src/templates"));
    await write("src/hello/functions/hello.function.ts", FUNCTION);
  }
}, 120_000);
