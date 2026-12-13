---
"@relkit/inspector": minor
"relkit": minor
---

Added (Labs): the Inspector has Emails and PDFs pages under Runtime. An email page renders an example or a form input in a sandboxed preview with HTML, text and source tabs, a light and dark toggle that emulates dark mode, and widths of 375, 600 and full; Send test sends after a confirmation through the selected entry, or to the outbox, and the Outbox tab lists what the application sent. A PDF page renders into the PDF viewer with its page count and size, previews A4 or Letter, and downloads the file. The bridge takes three new actions, `email.render`, `email.send` and `pdf.render`; `email.send` without the dialog's confirmation fails with `RELKIT_INSPECTOR_EMAIL_SEND_UNCONFIRMED`.
