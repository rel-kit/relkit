/** Checks a planned change to a deployed job with `diagnoseJobMigration` before it ships. */
import { expect, test } from "bun:test";
import { diagnoseJobMigration, type JobMigrationSnapshot } from "relkit/jobs";
import sendReceiptJob, { sendReceiptTask } from "./send-receipt.job.js";

// The job as it runs in production today, with accepted runs on record.
const deployed: JobMigrationSnapshot = {
  name: "sendReceipt",
  id: "receipts.send-job",
  idSource: "explicit",
  taskId: "receipts.send",
  taskVersion: "1",
  binding: "explicit",
  hasHistoricalRuns: true,
};

test("the job in source keeps the deployed identity", () => {
  const next: JobMigrationSnapshot = {
    ...deployed,
    name: sendReceiptJob.name,
    id: sendReceiptJob.id,
    taskId: sendReceiptTask.ref.id,
    taskVersion: sendReceiptTask.version,
  };
  expect(diagnoseJobMigration(deployed, next)).toEqual([]);
});

// #region diagnose
test("a new task version is reported as a breaking change", () => {
  const diagnostics = diagnoseJobMigration(deployed, { ...deployed, taskVersion: "2" });
  expect(diagnostics.map(({ code, breaking }) => ({ code, breaking }))).toEqual([
    { code: "TASK_VERSION_CHANGED", breaking: true },
  ]);
});
// #endregion diagnose
