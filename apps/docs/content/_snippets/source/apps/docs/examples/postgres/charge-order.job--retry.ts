export const chargeOrderTask = defineTask({
  id: "orders.charge",
  retry: { maxAttempts: 5, initialDelay: "1 second", maxDelay: "30 seconds", factor: 2 },
});
