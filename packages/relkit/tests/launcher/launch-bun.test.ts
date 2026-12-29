/** Stop signals the launcher receives reach the command it started. */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const module = resolve(import.meta.dir, "../../src/launcher/launch-bun.ts");

test("a closed terminal ends the child too", async () => {
  const folder = await mkdtemp(join(tmpdir(), "relkit-launch-"));
  try {
    const parent = join(folder, "parent.ts");
    const child = join(folder, "child.ts");
    await writeFile(
      child,
      "process.stdout.write(String(process.pid)); setInterval(() => undefined, 1000);",
    );
    await writeFile(
      parent,
      `import { launchBun } from ${JSON.stringify(module)};
process.exitCode = await launchBun(${JSON.stringify(child)}, []);`,
    );
    const process_ = Bun.spawn([process.execPath, parent], { stdout: "pipe", stderr: "ignore" });
    const { value } = await process_.stdout.getReader().read();
    const pid = Number(new TextDecoder().decode(value));
    process_.kill("SIGHUP");
    await process_.exited;
    expect(pid).toBeGreaterThan(0);
    expect(() => process.kill(pid, 0)).toThrow();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
