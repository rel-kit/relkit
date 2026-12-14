/** Tests for the `test-fakes` rule: `resourceProviders` becomes `fakes`, and the capability-keyed
 * `providers` of `createTestApplication` becomes `replace`, keyed by configuration key and entry. */
import { expect, test } from "bun:test";
import { testFakesRule } from "../../../src/migration/code-rules/test-fakes.js";
import { testContext } from "./fixture.js";

const config = `import { defineApp } from "relkit/config";
export default defineApp({ env, database: { events: postgres() }, providers: { default: inngest() } });
`;

function run(text: string) {
  const context = testContext({ sources: new Map([["relkit.config.ts", config]]) });
  return testFakesRule.apply({ path: "tests/app.test.ts", text }, context);
}

test("commerce's providers move under storage, cache and the jobs category", () => {
  const before = `import { createTestApplication } from "@relkit/testing/better-auth";
const application = await createTestApplication(config, {
  projectRoot,
  providers: {
    bucket: {
      assets,
      receipts: createTestBucketFake({ bucketId: "receipts" }),
    },
    cache: { requests: createTestCacheFake({ cacheId: "requests" }) },
    realtime: { default: createTestRealtimeProvider(root) },
    "agent-state": {
      agents: createTestAgentStateProvider(root),
    },
    job: { default: jobs, events: eventJobs },
    model: { smart: model },
    email: { email: outbox },
  },
});
`;
  const result = run(before);
  expect(result.findings).toEqual([]);
  expect(result.text).toBe(`import { createTestApplication } from "@relkit/testing/better-auth";
const application = await createTestApplication(config, {
  projectRoot,
  replace: {
    storage: {
      assets,
      receipts: createTestBucketFake({ bucketId: "receipts" }),
    },
    cache: {
      requests: createTestCacheFake({ cacheId: "requests" }),
      default: createTestRealtimeProvider(root),
      agents: createTestAgentStateProvider(root),
    },
    providers: {
      jobs: {
        default: jobs,
      },
      ai: {
        smart: model,
      },
      email: {
        email: outbox,
      },
    },
    database: {
      events: eventJobs,
    },
  },
});
`);
  expect(run(result.text).text).toBe(result.text);
});

test('resourceProviders: "fake" becomes fakes: "all" and "configured" is dropped', () => {
  const before = `import { createTestApplication } from "@relkit/testing";
const a = await createTestApplication(config, { resourceProviders: "fake" });
const b = await createTestApplication(config, { resourceProviders: "configured", projectRoot });
const c = await createTestApplication(config, {
  resourceProviders: "fake",
  providers: { "agent-state": { default: state } },
});
`;
  const result = run(before);
  expect(result.findings).toEqual([]);
  expect(result.text).toBe(`import { createTestApplication } from "@relkit/testing";
const a = await createTestApplication(config, { fakes: "all" });
const b = await createTestApplication(config, { projectRoot });
const c = await createTestApplication(config, {
  fakes: "all",
  replace: { cache: { default: state } },
});
`);
});

test("one entry under two capabilities, or a spread, is left with a finding", () => {
  const before = `import { createTestApplication } from "@relkit/testing";
const a = await createTestApplication(config, {
  providers: { cache: { default: cache }, realtime: { default: channels } },
});
const b = await createTestApplication(config, { providers: { ...others } });
`;
  const result = run(before);
  expect(result.text).toBe(before);
  expect(result.findings.map(({ line, message }) => [line, message])).toEqual([
    [
      3,
      'cache.default is replaced under two capabilities; keep one replacement; write fakes: "all" and replace, keyed by configuration key and entry, by hand.',
    ],
    [
      5,
      'providers holds a spread or a method; write fakes: "all" and replace, keyed by configuration key and entry, by hand.',
    ],
  ]);
});

test("a file that does not import createTestApplication is left alone", () => {
  const before = `const runtime = createTestRuntime({ providers: { cache: { requests } } });\n`;
  expect(run(before)).toEqual({ text: before, findings: [] });
});
