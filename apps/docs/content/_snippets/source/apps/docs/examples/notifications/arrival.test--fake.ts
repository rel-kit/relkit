const push = createTestPushFake();
const faked = await createTestApplication(config, {
  projectRoot,
  fakes: "all",
  replace: { providers: { push: { default: push } } },
});
