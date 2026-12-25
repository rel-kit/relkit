test("a cancelled arrival is never pushed", async () => {
  const { runtime, notifications, clock } = app;
  const before = await notifications.sent();
  const { notificationId } = await runtime.invoke(announceArrival, arrival);
  await runtime.invoke(cancelArrival, { notificationId });

  await clock.advance(60_000);
  await notifications.deliver();
  expect(await notifications.sent()).toEqual(before);
  const inbox = await notifications.inbox("ada");
  expect(inbox.map(({ id }) => id)).not.toContain(notificationId);
});
