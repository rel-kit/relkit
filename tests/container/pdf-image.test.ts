/**
 * Builds the image of a generated `api` app with one PDF from the files `relkit docker` writes,
 * once per package manager (Bun with `bun.lock`, Node with npm by default), and renders the PDF
 * inside the container, which has no font installed: the same two pages, text, default font and
 * application font as under `relkit dev` and `relkit start`.
 */
import { afterEach, expect, test } from "bun:test";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createImageApp, IMAGE_MANAGERS, type ImageManager } from "./image-app.fixture.ts";
import { startApp } from "./image-services.fixture.ts";
import { containerLogs, docker, waitForStatus } from "./docker.fixture.ts";
import { readPdfSummary } from "../../packages/cli/tests/pdf-read.ts";

const roots: string[] = [];
const images: string[] = [];
const containers: string[] = [];
const managers = (process.env.RELKIT_IMAGE_MANAGERS ?? "bun,npm").split(",") as ImageManager[];
const overlay = join(import.meta.dir, "fixtures/image-pdfs");

afterEach(async () => {
  for (const name of containers.splice(0)) await docker(["rm", "--force", name]);
  for (const image of images.splice(0)) await docker(["image", "rm", "--force", image]);
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
}, 120_000);

for (const manager of managers) {
  const runtime = IMAGE_MANAGERS[manager];
  test(`${runtime} image from ${manager} renders the PDF with its fonts and image`, async () => {
    const root = await createImageApp(manager, roots, {
      overlay,
      dependencies: {
        "takumi-pdf": "0.22.2",
        react: "19.2.8",
        "react-dom": "19.2.8",
        "@types/react": "19.2.18",
      },
    });
    await templateSettings(root);
    const image = `relkit-pdf-image-test:${manager}-${process.pid}-${Date.now()}`;
    images.push(image);
    const child = Bun.spawn(["docker", "build", "--progress=plain", "--tag", image, root], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(code, out + err).toBe(0);
    const name = `${image.replace(/[:]/g, "-")}-pdf`;
    containers.push(name);
    const app = await startApp(image, name);
    const url = `http://127.0.0.1:${app.port}`;
    expect(await waitForStatus(`${url}/healthz`, 200), await containerLogs(name)).toBe(true);
    const response = await fetch(`${url}/invoice`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: url },
      body: JSON.stringify({ name: "Ada" }),
    });
    const body = await response.text();
    expect(response.status, `${body}\n${await containerLogs(name)}`).toBe(200);
    const { bytes, ...rest } = JSON.parse(body) as Record<string, string>;
    expect(rest).toEqual({ filename: "invoice-Ada.pdf", contentType: "application/pdf" });
    // The same two A4 pages, text and fonts as under relkit dev and relkit start.
    const pdf = await readPdfSummary(bytes ?? "");
    expect(pdf.fonts).toEqual(["Inter-Regular", "InterDisplay-Regular"]);
    expect(pdf.pages.map(({ width, height }) => [width, height])).toEqual([
      [595, 842],
      [595, 842],
    ]);
    expect(pdf.pages[0]?.text).toContain("Invoice for Ada");
    expect(pdf.pages[0]?.text).toContain("Ada page 1 of 2");
    expect(pdf.pages[1]?.text).toContain("Line 30");
    expect(pdf.pages[1]?.text).toContain("Ada page 2 of 2");
  }, 900_000);
}

/**
 * Adds what templates need to the generated `tsconfig.json`, as `RELKIT_TEMPLATE_TSCONFIG` asks.
 * @param root - Application root.
 */
async function templateSettings(root: string): Promise<void> {
  const path = join(root, "tsconfig.json");
  const config = JSON.parse(await readFile(path, "utf8")) as {
    compilerOptions: Record<string, unknown>;
    include: string[];
    files: string[];
  };
  config.compilerOptions.jsx = "react-jsx";
  config.include.push("src/templates/**/*.tsx");
  config.files.push(".relkit/generated/template-checks.ts");
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}
