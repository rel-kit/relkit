const harness = createEmailsConformanceHarness({
  create: () => createStarterEmailProvider({ store }) as never,
  capabilities: starterEmailCapabilities,
  delivered: (id) => emails.get(id),
  fail: (next) => {
    failure = next;
  },
});

describe("starter email conformance", () => {
  for (const item of harness.cases) test(item.description, () => harness.run(item.id));
  test("every case passes and none is not applicable", async () => {
    const report = await runConformance(harness);
    expect(report.results.map((result) => result.outcome)).toEqual(harness.cases.map(() => "pass"));
  });
});
