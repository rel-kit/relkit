test("the inbox has it at once, the push waits a minute", async () => {
  const { runtime, notifications, clock } = app;
  await runtime.invoke(announceArrival, arrival);
  expect(await notifications.inbox("ada")).toMatchObject([
    { notification: "orders.orderArriving", body: "Arrives in 5 minutes.", readAt: null },
  ]);
  await notifications.deliver();
  expect(await notifications.sent()).toEqual([]);

  await clock.advance(60_000);
  await notifications.deliver();
  expect(await notifications.sent()).toMatchObject([
    { userId: "ada", title: "Your order is almost there", url: "/orders/ord_1042" },
  ]);
});
