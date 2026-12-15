/**
 * The `--timings` table of a cached `relkit dev` start (tasks 4.7 and 4.10 of
 * `fast-start-and-build`): it has a "load the CLI" line and a "load the command" line, and none of
 * the stages that task 1.9 cut or moved after "Ready": no evaluation, no graph build, no
 * configuration import and no check worker.
 */
import { expect, test } from "bun:test";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";
import { startDev } from "../cache/dev-start-fixture.js";

registerCommandCleanup();

const CUT = [
  "evaluate modules",
  "build the graph",
  "load relkit.config.ts",
  "start the check worker",
  "load the check worker",
  "check in the worker",
];

/**
 * Reads the labels and durations of the table printed at readiness.
 * @param output - Everything the command printed.
 * @returns Label to milliseconds, in order.
 */
function readinessTable(output: string): Map<string, number> {
  const lines = output.split("\n");
  const start = lines.findIndex((line) => line.trim() === "timings");
  const rows = new Map<string, number>();
  for (const line of lines.slice(start + 1)) {
    const match = /^\s+(.+?)\s+(\d+) ms$/u.exec(line);
    if (match === null) continue;
    rows.set(match[1]!, Number(match[2]));
    if (match[1] === "total") break;
  }
  return rows;
}

test("a cached start loads the CLI and the command, and runs no cut stage before Ready", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await (await startDev(root)).stop();
  const cached = await startDev(root);
  await cached.stop();
  const table = readinessTable(cached.output());
  expect(table.get("total")).toBeGreaterThan(0);
  expect(table.get("load the CLI")).toBeGreaterThan(0);
  expect(table.has("load the command")).toBe(true);
  expect(table.has("cache: hit")).toBe(true);
  for (const label of CUT) expect([...table.keys()]).not.toContain(label);
}, 180_000);
