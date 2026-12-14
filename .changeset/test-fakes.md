---
"@relkit/testing": minor
"@relkit/cli": minor
"relkit": minor
---

`createTestApplication` takes `fakes: "all"`, which gives every entry its fake, and `replace`, keyed by configuration key and entry, such as `replace: { storage: { assets: fake } }` or `replace: { providers: { email: { marketing: fake } } }`. Each fake is at `app.fakes.<key>.<entry>`. An entry without a fake, such as a model, fails the start under `fakes: "all"` unless `replace` gives it one. `resourceProviders: "fake"` and the capability-keyed `providers` option still work and warn once with `RELKIT_DEPRECATED_TEST_PROVIDERS`. Rule `test-fakes` rewrites them. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#test-fakes)
