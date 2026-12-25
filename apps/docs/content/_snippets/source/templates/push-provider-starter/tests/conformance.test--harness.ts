const harness = createPushConformanceHarness({
  create: () => createStarterPushProvider({ service }),
  behavior: starterPushBehavior,
  answer: (next) => {
    answer = next;
  },
  received: () => calls.map(received),
  // Name every key the adapter is created with; the suite looks for them in reasons and logs.
  secrets: [],
  audience: { value: { topic: "news" }, to: "news" },
});

describe("starter push conformance", () => {
  for (const item of harness.cases) test(item.description, () => harness.run(item.id));
  test("only the cases of what it does not declare are left out", async () => {
    const report = await runConformance(harness);
    expect(report.results.filter(({ outcome }) => outcome === "fail")).toEqual([]);
    expect(report.results.filter(({ outcome }) => outcome === "skip").map(({ id }) => id)).toEqual([
      "device-fid",
      "user",
      "languages",
      "forget",
      "cancel",
      "identify",
    ]);
  });
});
