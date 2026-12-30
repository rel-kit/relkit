---
"relkit": patch
"@relkit/testing": patch
"@relkit/client": patch
"@relkit/trigger": patch
"@relkit/inngest": patch
"@relkit/better-auth": patch
"@relkit/fcm": patch
"@relkit/langchain": patch
"@relkit/mysql": patch
"@relkit/onesignal": patch
"@relkit/resend": patch
"@relkit/s3": patch
"@relkit/sentry": patch
"@relkit/ses": patch
"@relkit/usesend": patch
---

Fixed: the message of a RelKit error is one sentence. Its code is in `error.code` and its next step in `error.failure`; emails, notifications, PDFs, caches, buckets and job services put all three in the message before. [Codes whose message changed](https://relkit.dev/guides/upgrade/relkit-1-11#messages)
