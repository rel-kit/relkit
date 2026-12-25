test("a closed road goes to the depot", async () => {
  await app.runtime.invoke(closeRoad, { road: "Ring Road", depot: "cairo" });
  await app.notifications.deliver();
  expect(await app.notifications.sent()).toContainEqual(
    expect.objectContaining({
      notification: "orders.roadClosed",
      userId: null,
      to: { group: "depot-cairo" },
    }),
  );
});
