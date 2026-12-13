---
"@relkit/testing": minor
---

Added (Labs): a test application renders `context.pdfs.<name>.render()` with the Inter font that ships with `relkit` and the files under `src/templates/pdfs/`, as `relkit dev` does. A test application now starts no email entry of `providers`: every email goes to the in-memory outbox that `app.emails.sent()` reads, so a test needs none of the entry's variables, such as `RESEND_API_KEY`.
