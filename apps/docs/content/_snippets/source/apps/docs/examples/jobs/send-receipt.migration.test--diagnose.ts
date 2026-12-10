test("a new task version is reported as a breaking change", () => {
  const diagnostics = diagnoseJobMigration(deployed, { ...deployed, taskVersion: "2" });
  expect(diagnostics.map(({ code, breaking }) => ({ code, breaking }))).toEqual([
    { code: "TASK_VERSION_CHANGED", breaking: true },
  ]);
});
