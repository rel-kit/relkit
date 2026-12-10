import { useJobRun, useJobTrigger, useRelkitClient } from "@relkit/client/react";
export function ExportOrders() {
  const { status } = useRelkitClient();
  const submit = useJobTrigger("exportOrders");
  const run = useJobRun("exportOrders", submit.data ? { runId: submit.data.runId } : {});
}
