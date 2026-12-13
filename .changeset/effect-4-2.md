---
"relkit": patch
"@relkit/better-auth": patch
"@relkit/cli": patch
"create-relkit": patch
"@relkit/ai-sdk": patch
"@relkit/client": patch
"@relkit/inngest": patch
"@relkit/inspector": patch
"@relkit/langchain": patch
"@relkit/mongodb": patch
"@relkit/mysql": patch
"@relkit/otlp": patch
"@relkit/postgres": patch
"@relkit/redis": patch
"@relkit/s3": patch
"@relkit/sentry": patch
"@relkit/trigger": patch
---

Effect and the `@effect/*` packages move from 4.0.1 to 4.2.1, and new projects pin 4.2.1. In Effect 4.2, an operation whose typed failure is followed by a failing finalizer ends with both as defects, so operation logs now name the operation's own error (with its constant-case `error_code`) instead of the finalizer's. Better Auth calls that fail and then fail cleanup still reject with an `AggregateError` holding the native error and the cleanup defect. Returning a stream iterator during a pending pull again waits for the source to release its admission before it settles.
