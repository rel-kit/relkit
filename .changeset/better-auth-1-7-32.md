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

Breaking: RelKit needs Better Auth 1.7.32, before 1.7.7. Better Auth before 1.7.16 has a high-severity advisory, [GHSA-q747-mqgr-4gh7](https://github.com/advisories/GHSA-q747-mqgr-4gh7): in an app that uses the phone number plugin, an attacker can save a victim's number on their own account, and the victim's next sign-in by phone code opens the attacker's account. If you use that plugin, also clear the unverified numbers already saved. On another Better Auth version, `relkit check`, `relkit build` and the server stop with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED`. No code changes for RelKit's API: run `bun add better-auth@1.7.32`. A few Better Auth behaviors changed too. See [Require Better Auth 1.7.32](https://relkit.dev/guides/upgrade/better-auth-1-7-32#better-auth-1-7-32).
