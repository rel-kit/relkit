---
"@relkit/ai-sdk": patch
"@relkit/langchain": patch
"@relkit/otlp": patch
"@relkit/redis": patch
"@relkit/s3": patch
"@relkit/sentry": patch
"@relkit/trigger": patch
"create-relkit": patch
---

Changed: the TSDoc examples and READMEs of `@relkit/ai-sdk` and `@relkit/langchain` use `s` from `relkit/schema`, since `z` is removed in 1.0.0. The other packages change only through the repository's root scripts and their tests. No published API of these packages changes.
