/** Checks that the removed job spellings no longer type-check: `defineApp`'s `jobs` and `job`
 * keys, `defaults`, the `service` and `profile` props of `defineJob`, and `@relkit/effect-mq`. */
import { defineApp, defineEnv } from "relkit/config";
import { defineJob, defineTask } from "relkit/jobs";
import { s as z } from "relkit/schema";
import { postgres } from "@relkit/postgres";
// @ts-expect-error `@relkit/effect-mq` was removed; jobs run on Postgres: database: { default: postgres() }
import { effectMq } from "@relkit/effect-mq";

const env = defineEnv({});

defineApp({ env, database: { default: postgres() } });
// @ts-expect-error `jobs` was removed; jobs use a Postgres `database` entry or a job service
defineApp({ env, jobs: { default: postgres() } });
// @ts-expect-error the singular `job` provider key was removed
defineApp({ env, job: postgres() });
// @ts-expect-error `defaults` was removed; a job names its entry with `connection`
defineApp({ env, database: { default: postgres() }, defaults: { jobs: "default" } });
// @ts-expect-error `compatibility.legacyJobs` was removed with the legacy jobs
defineApp({ env, compatibility: { legacyJobs: true } });
// The unresolved import above is the type error; the old entry itself is untyped.
defineApp({ env, providers: { mq: effectMq() } });

const task = defineTask({
  id: "types.removed-forms-task",
  version: "1",
  input: z.object({ orderId: z.string() }),
  output: z.object({ sent: z.boolean() }),
  handler: async () => ({ sent: true }),
});

defineJob({ name: "sendReceipt", task, connection: "default" });
// @ts-expect-error `service` was removed; use `connection`
defineJob({ name: "sendReceiptByService", task, service: "default" });
// @ts-expect-error `profile` was removed; use `connection`
defineJob({ name: "sendReceiptByProfile", task, profile: "default" });
// @ts-expect-error jobs bind a task; function targets were removed with the legacy jobs
defineJob({ id: "types.function-target", name: "functionTarget", target: task, retry: {} });
