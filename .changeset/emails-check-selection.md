---
"@relkit/cli": minor
---

Added (Labs): RelKit discovers `*.email.ts` and `*.pdf.ts` files, and `relkit check` picks the email entry of `providers` with the same rule as other features. In development, `relkit check` and startup print `RELKIT_EMAIL_LOCAL_OUTBOX`: emails go to the local outbox and are not sent. The production check fails for an email when no entry serves `email`. A passing `relkit check` now prints its information lines above `Checked …`.
