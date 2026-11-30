/**
 * The deliberate break of the Railway newcomer candidate: `local-durable-state` keeps jobs on
 * Postgres and puts events on the local filesystem provider, and an unknown value stops the run.
 */
import { expect, test } from "bun:test";
import {
  backendCommands,
  backendSelectionProblem,
  newcomerBreak,
} from "../../scripts/railway-newcomer/project.ts";

const BOTH = "postgresJob(...) postgresEvent(...)";
const JOBS_ONLY = "postgresJob(...) localEvent(...)";

test("without a break the candidate selects Postgres for jobs and events", () => {
  expect(newcomerBreak(undefined)).toBe("none");
  expect(newcomerBreak("")).toBe("none");
  expect(backendCommands("none")).toEqual([
    ["add", "jobs", "--provider", "postgres"],
    ["add", "events", "--provider", "postgres"],
  ]);
  expect(backendSelectionProblem(BOTH, "none")).toBeUndefined();
  expect(backendSelectionProblem(JOBS_ONLY, "none")).toContain("Postgres events provider");
});

test("the local-durable-state break puts events on the local provider", () => {
  expect(newcomerBreak("local-durable-state")).toBe("local-durable-state");
  expect(backendCommands("local-durable-state")).toEqual([
    ["add", "jobs", "--provider", "postgres"],
    ["add", "events", "--provider", "local", "--profile", "postgres"],
  ]);
  expect(backendSelectionProblem(JOBS_ONLY, "local-durable-state")).toBeUndefined();
  expect(backendSelectionProblem(BOTH, "local-durable-state")).toContain("still selects");
});

test("an unknown break stops the run", () => {
  expect(() => newcomerBreak("typo")).toThrow('Unknown RELKIT_TEST_RAILWAY_BREAK "typo"');
});
