/**
 * `relkit check` and startup print which entry runs the jobs that name no connection, when a job
 * service takes them beside a Postgres `database` entry, and print nothing otherwise.
 */
import { expect, test } from "bun:test";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineEnv } from "relkit/config";
import { defineJob, defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { jobRoutingNote } from "../../packages/cli/src/commands/job-routing-note.ts";
import { inngest } from "../../integrations/packages/inngest/src/index.ts";
import { postgres } from "../../integrations/packages/postgres/src/index.ts";

const task = defineTask({
  id: "orders.export",
  version: "1",
  input: s.object({}),
  output: s.object({}),
  handler: async () => ({}),
});
const job = defineJob({ name: "exportOrders", task });

function graph(options: Record<string, unknown>, jobs: readonly unknown[] = [job]): string {
  const app = Reflect.apply(defineApp, undefined, [{ env: defineEnv({}), ...options }]);
  const result = normalizeCompilation({
    descriptors: [app, task, ...jobs],
    runtimeIntegrationPackages: [
      ["inngest", "@relkit/inngest", "inngest"],
      ["postgres", "@relkit/postgres", "postgres-job"],
    ].map(([integrationId, packageName, adapterId]) => ({
      integrationId: integrationId!,
      packageName: packageName!,
      packageVersion: "0.1.0",
      exportName: "./runtime",
      registrations: [{ capability: "job", adapterId: adapterId!, protocolVersion: 1 }],
    })),
  });
  return result.outputs.graph;
}

test("a job service beside a Postgres entry is named", () => {
  expect(
    jobRoutingNote(graph({ database: { default: postgres() }, providers: { inngest: inngest() } })),
  ).toBe("jobs without a connection run on providers.inngest, not on database.default");
});

test("nothing is printed without a Postgres entry, without a job service or without such jobs", () => {
  expect(jobRoutingNote(graph({ providers: { inngest: inngest() } }))).toBeUndefined();
  expect(jobRoutingNote(graph({ database: { default: postgres() } }))).toBeUndefined();
  const onDatabase = defineJob({ name: "exportOrders", task, connection: "default" });
  expect(
    jobRoutingNote(
      graph({ database: { default: postgres() }, providers: { inngest: inngest() } }, [onDatabase]),
    ),
  ).toBeUndefined();
});
