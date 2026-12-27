---
"@relkit/ai-sdk": minor
"@relkit/better-auth": minor
"@relkit/cli": minor
"@relkit/client": minor
"@relkit/fcm": minor
"@relkit/inngest": minor
"@relkit/inspector": minor
"@relkit/langchain": minor
"@relkit/mongodb": minor
"@relkit/mysql": minor
"@relkit/onesignal": minor
"@relkit/otlp": minor
"@relkit/postgres": minor
"@relkit/redis": minor
"@relkit/resend": minor
"@relkit/s3": minor
"@relkit/sentry": minor
"@relkit/ses": minor
"@relkit/testing": minor
"@relkit/trigger": minor
"@relkit/usesend": minor
"create-relkit": minor
"relkit": minor
---

Breaking: RelKit needs Bun 1.4.1 or later, before 1.3.10. On an older Bun the server refuses to start with `RELKIT_BUN_VERSION_UNSUPPORTED`, because older releases can stop the whole server when a client leaves early. No code changes: run `bun upgrade`, then move `packageManager`, your `Dockerfile` and CI. Node 22 and 24 are unaffected. See [Require Bun 1.4.1](https://relkit.dev/guides/upgrade/bun-1-4-1#bun-1-4-1).
