const chargeOrderJob = defineJob({
  id: "orders.charge-job",
  name: "chargeOrder",
  task: chargeOrderTask,
  admission: { idempotency: { key: "orderId", retention: "7 days" } },
});
