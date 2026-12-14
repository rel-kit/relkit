/**
 * `RELKIT_ID_FORMAT` for invented keys (design D25): an entry key, a channel event key and a
 * schedule ID with `-`, `_` or `.` are reported at the level of `check.idFormat`, each saying what is
 * keyed by it; camelCase keys are not reported. The scenarios of "Invented configuration keys are
 * camelCase", "Channel event keys are camelCase" and "Schedule IDs are camelCase".
 */
import { expect, test } from "bun:test";
import { defineApp, defineEnv } from "relkit/config";
import { s3 } from "../../integrations/packages/s3/src/index.ts";
import { keyFormatDiagnostics } from "../../packages/cli/src/compiler/key-format-checks.ts";
import { checkRuleOf } from "../../packages/cli/src/compiler/check-levels.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";

const source = { file: "src/x.ts", line: 3, column: 1 };

function extracted(kind: string, id: string, metadata: object): ExtractedDescriptor {
  return { descriptor: { kind, id, metadata }, source } as unknown as ExtractedDescriptor;
}

test("a hyphenated entry key keeps working and is reported, saying objects are stored under it", () => {
  const app = defineApp({
    env: defineEnv({}),
    storage: { "agent-workspace": s3(), assets: s3() },
  }) as unknown as {
    readonly entries: object;
    readonly bucket: { readonly profiles: Record<string, object> };
  };
  // The entry works as written and reads AGENT_WORKSPACE_S3_*, then S3_*.
  expect(Object.keys(app.bucket.profiles)).toEqual(["agent-workspace", "assets"]);
  expect(JSON.stringify(app.bucket.profiles["agent-workspace"])).toContain(
    '"name":"AGENT_WORKSPACE_S3_ACCESS_KEY_ID"',
  );
  const found = keyFormatDiagnostics([extracted("app", "app", { entries: app.entries })]);
  expect(found.map(({ code }) => code)).toEqual(["RELKIT_ID_FORMAT"]);
  expect(found[0]!.severity).toBe("warning");
  expect(found[0]!.message).toContain('"agent-workspace" of storage');
  expect(found[0]!.message).toContain("objects are stored under it");
  expect(checkRuleOf("RELKIT_ID_FORMAT")).toBe("idFormat");
});

test("entry keys of a providers category and the stores are read; camelCase keys are not reported", () => {
  const entries = {
    database: { default: ["database"] },
    cache: { rate_limits: ["cache"], requests: ["cache"] },
    "providers.email": { "marketing.mail": ["email"], transactional: ["email"] },
  };
  const found = keyFormatDiagnostics([extracted("app", "app", { entries })]);
  expect(found.map(({ message }) => message.split(" is not")[0])).toEqual([
    'The entry key "rate_limits" of cache',
    'The entry key "marketing.mail" of providers.email',
  ]);
});

test("a dotted event key is reported at the channel and names its camelCase key", () => {
  const found = keyFormatDiagnostics([
    extracted("channel", "orders.updates", { events: { "status.changed": {}, posted: {} } }),
  ]);
  expect(found).toHaveLength(1);
  expect(found[0]!.message).toContain('"status.changed" of channel orders.updates');
  expect(found[0]!.message).toContain("statusChanged");
  expect(found[0]!.suggestion).toContain("--accept-identity-change");
  expect(
    keyFormatDiagnostics([extracted("channel", "a.b", { events: { statusChanged: {} } })]),
  ).toEqual([]);
});

test("a hyphenated schedule ID of a job or a task's job is reported, saying the schedule is keyed by it", () => {
  const found = keyFormatDiagnostics([
    extracted("job", "orders.cleanup", { schedules: [{ id: "daily-cleanup" }, { id: "hourly" }] }),
    extracted("task", "orders.sync", { job: { schedules: [{ id: "nightly_sync" }] } }),
  ]);
  expect(found.map(({ message }) => message.split(" is not")[0])).toEqual([
    'The schedule ID "daily-cleanup"',
    'The schedule ID "nightly_sync"',
  ]);
  expect(found[0]!.message).toContain("keyed by that ID");
  expect(
    keyFormatDiagnostics([extracted("job", "j", { schedules: [{ id: "dailyCleanup" }] })]),
  ).toEqual([]);
});
