/**
 * The report of the development server process started early (task 4.7 of `fast-start-and-build`):
 * it stamps every project file its imports loaded, not only the manifest's modules, so a save to a
 * helper before the check also drops the process; and it records the variables the application
 * reads, including through `Object.hasOwn`.
 */
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fileStamp } from "../../src/supervisor/server-prewarm-files.js";

const CHILD = fileURLToPath(
  new URL("../../src/supervisor/server-prewarm-child.ts", import.meta.url),
);

interface Report {
  readonly stamps: Readonly<Record<string, string>>;
  readonly read: readonly string[];
}

/**
 * Runs the process over a project and waits for its report.
 * @param root - Project root.
 * @returns The report.
 */
async function report(root: string): Promise<Report> {
  let done: (value: Report) => void = () => undefined;
  const received = new Promise<Report>((resolve) => {
    done = resolve;
  });
  const child = Bun.spawn(
    [
      process.execPath,
      CHILD,
      join(root, ".relkit", "cache", "server-prewarm.ts"),
      join(root, ".relkit", "generated", "runtime.manifest.ts"),
    ],
    {
      cwd: root,
      stdio: ["ignore", "ignore", "inherit"],
      ipc: (message: { readonly relkitPrewarmImported?: Report }) => {
        if (message.relkitPrewarmImported !== undefined) done(message.relkitPrewarmImported);
      },
    },
  );
  try {
    return await received;
  } finally {
    child.kill();
    await child.exited;
  }
}

/**
 * Runs the process over a project of one function and the helper it imports.
 * @param helper - Source of the helper.
 * @param check - Receives the project root and the report.
 */
async function withHelper(
  helper: string,
  check: (root: string, received: Report) => void,
): Promise<void> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "relkit-prewarm-child-")));
  try {
    await mkdir(join(root, ".relkit", "cache"), { recursive: true });
    await mkdir(join(root, ".relkit", "generated"), { recursive: true });
    await mkdir(join(root, "src", "orders"), { recursive: true });
    await writeFile(join(root, ".relkit", "cache", "server-prewarm.ts"), "export {};\n");
    await writeFile(
      join(root, ".relkit", "generated", "runtime.manifest.ts"),
      'import { handler } from "../../src/orders/function.ts";\nexport const manifest = { handler };\n',
    );
    await writeFile(
      join(root, "src", "orders", "function.ts"),
      'import { label } from "./helper.ts";\nexport const handler = () => label;\n',
    );
    await writeFile(join(root, "src", "orders", "helper.ts"), helper);

    check(root, await report(root));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("the early server process stamps every project file it loaded and each variable read", () =>
  withHelper(
    'export const label = Object.hasOwn(process.env, "ORDERS_LABEL") ? "set" : "unset";\n',
    (root, { stamps, read }) => {
      expect(Object.keys(stamps).sort()).toEqual([
        join(root, "src", "orders", "function.ts"),
        join(root, "src", "orders", "helper.ts"),
      ]);
      expect(read).toContain("ORDERS_LABEL");
    },
  ));

// The process keeps the failure, and the registry does not name the helper that caused it.
test("a function that failed to load never matches its file, so the process is not used", () =>
  withHelper('throw new Error("not yet");\nexport const label = "";\n', (root, { stamps }) => {
    const file = join(root, "src", "orders", "function.ts");

    expect(stamps[file]).toBeDefined();
    expect(stamps[file]).not.toBe(fileStamp(root, file));
  }));
