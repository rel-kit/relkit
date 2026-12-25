await faked.runtime.invoke(moveDriver, { driverId: "ada", from: "giza", to: "cairo" });
await faked.notifications.deliver();
expect(push.calls).toContainEqual(
  expect.objectContaining({ kind: "join", entry: "default", group: "depot-cairo" }),
);

push.answer({ status: "refused", scope: "message", reason: "The road has no name." });
await faked.runtime.invoke(closeRoad, { road: "", depot: "cairo" });
await faked.notifications.deliver();
expect(push.calls.at(-1)).toMatchObject({ kind: "send" });
expect(await faked.notifications.sent()).toEqual([]);
