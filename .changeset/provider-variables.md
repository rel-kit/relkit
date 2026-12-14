---
"relkit": minor
"@relkit/inspector": patch
"@relkit/resend": minor
"@relkit/usesend": minor
"@relkit/ses": minor
"@relkit/inngest": minor
"@relkit/trigger": minor
---

An entry of `providers` reads its own variables first, as `database`, `cache` and `storage` entries do: `marketing: resend()` reads `MARKETING_RESEND_API_KEY`, then `RESEND_API_KEY`. The entry `default` reads `RESEND_API_KEY` only, and an option that names a variable wins. So two entries of one adapter without options, such as `transactional: resend()` and `marketing: resend()`, no longer fail with `RELKIT_APP_ENTRY_NAME_CONFLICT`, and an application that sets only the plain names still works. The startup check, the Inspector and the configuration reference name the prefixed variable and its fallback.
