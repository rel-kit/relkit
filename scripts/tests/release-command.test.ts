/** Release packing commands retain diagnostics and join their owned process group on timeout. */
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registryCommand } from "../registry-command.js";
import { command } from "../release-check-support.js";

test("release commands return stdout and preserve nonzero-exit diagnostics", async () => {
  expect(await command(process.execPath, ["-e", 'console.log("complete")'])).toBe("complete\n");
  await expect(
    command(process.execPath, ["-e", 'console.error("packing failed");process.exit(7)']),
  ).rejects.toThrow("packing failed");
});

test("release command deadlines terminate and join the owned process group", async () => {
  let message = "";
  try {
    await command(
      process.execPath,
      ["-e", 'console.log(process.pid);console.error("stalled install");setInterval(()=>{},100)'],
      process.cwd(),
      1_000,
    );
  } catch (error) {
    message = String(error);
  }
  expect(message).toContain("timed out after 1000ms");
  expect(message).toContain("stalled install");
  const pid = Number(message.split("\n")[1]);
  expect(pid).toBeGreaterThan(0);
  expect(() => process.kill(-pid, 0)).toThrow();
});

/** A script that counts its starts in `starts` and does `then` from start `from` on, else hangs. */
const counted = (from: number, then: string) => [
  "-e",
  `const fs=require("node:fs");fs.appendFileSync("starts","x");
   if(fs.readFileSync("starts","utf8").length>=${from}){${then}}else setInterval(()=>{},100)`,
];

test("a stalled registry command is repeated, and only a stalled one", async () => {
  const directory = mkdtempSync(join(tmpdir(), "relkit-registry-command-"));
  const starts = () => readFileSync(join(directory, "starts"), "utf8").length;
  const run = (script: string[]) => registryCommand(process.execPath, script, directory, 1_500, 2);
  try {
    expect(await run(counted(2, 'console.log("resolved")'))).toBe("resolved\n");
    expect(starts()).toBe(2);
    rmSync(join(directory, "starts"));
    await expect(run(counted(1, "process.exit(7)"))).rejects.toThrow("failed (7)");
    expect(starts()).toBe(1);
    rmSync(join(directory, "starts"));
    await expect(run(counted(9, ""))).rejects.toThrow("timed out after 1500ms");
    expect(starts()).toBe(2);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}, 20_000);
