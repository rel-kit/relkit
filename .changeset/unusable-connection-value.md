---
"relkit": minor
---

Startup can name the variable whose value a provider cannot use. An adapter's `create` throws `ProviderBindingResolutionError` with the new code `INVALID_CONNECTION_VALUE`, the field and a reason, and startup fails with `RELKIT_PROVIDER_CONFIGURATION_INVALID`, the variable's name and that reason. The text of any other error an adapter throws there stays hidden.
