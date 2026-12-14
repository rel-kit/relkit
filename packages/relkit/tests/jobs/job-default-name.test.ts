/**
 * A job with neither `name` nor `id` has no name until the manifest binds its ID to the file's word;
 * then `name` reads that word. A job with an `id` is named after the id's last segment at once.
 */
import { expect, test } from "vitest";
import { s } from "../../src/schema/index.js";
import { defineJob, defineTask } from "../../src/jobs/index.ts";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";

const task = defineTask({
  id: "orders.cleanup",
  version: "1",
  input: s.object({}),
  output: s.object({}),
  handler: async () => ({}),
});

test("a job without name or id reads undefined until its ID is bound, then the word", () => {
  const job = defineJob({ task }) as unknown as { readonly name: string | undefined };
  expect(job.name).toBeUndefined();
  bindDescriptorIdentity(job, "cleanupOrders");
  expect(job.name).toBe("cleanupOrders");
});

test("a job with an id is named after its last segment", () => {
  const job = defineJob({ id: "orders.nightly-export", task }) as unknown as { name: string };
  expect(job.name).toBe("nightlyExport");
});
