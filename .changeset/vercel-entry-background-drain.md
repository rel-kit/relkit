---
"@relkit/cli": patch
---

The Vercel function entry that `relkit deploy init vercel` writes no longer lets a failed background drain end the function: the drain after each response is caught and logged whether or not Vercel provides `waitUntil` for the invocation, and a failed cron drain answers 503 with a logged error instead of throwing. Run `relkit deploy init vercel --force` to rewrite `api/relkit.mjs` in an existing project.
