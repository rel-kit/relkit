const testApp = await createTestApplication(config, {
  projectRoot: resolve(import.meta.dir, "../.."),
  fakes: "all",
});
