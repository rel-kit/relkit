---
"relkit": minor
"@relkit/cli": minor
---

`providers` groups its entries by category: `ai` for models, `jobs` for job services and `email` for email services, such as `providers: { jobs: { default: inngest() }, email: { transactional: resend() } }`. An entry's key stays its stored name and its variable prefix; the category is not part of either. An adapter in the wrong category is a type error and `RELKIT_PROVIDER_CATEGORY`. The flat map still works, and `relkit check` reports it as `RELKIT_DEPRECATED_PROVIDER_MAP`. Rule `provider-categories` moves each entry into its category under the key it has, and `relkit add email` writes the category form. A feature that two or more entries can serve, none keyed `default`, and that names none now fails with `RELKIT_CONNECTION_REQUIRED`, which lists the names; it was `RELKIT_PROVIDER_PROFILE_UNKNOWN`. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#provider-categories)
