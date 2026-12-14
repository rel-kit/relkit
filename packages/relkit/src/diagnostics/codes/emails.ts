/** Codes the email client and the commands report for emails. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const emailCodes = [
  {
    code: "RELKIT_EMAIL_OPERATION_UNSUPPORTED",
    title: "The email adapter does not support an operation",
    happened:
      "A call used an operation or option, such as `cancel`, `get`, `sendBatch` or `scheduledAt`, that the adapter of the email's entry does not declare. RelKit refused it before any request, so nothing was sent or changed. The message names the entry, the adapter and the operation. The typed client hides these members; this error is for a call that got past the types, such as through a cast.",
    fix: "Remove the operation from the call, or send the email through an entry whose adapter supports it by setting `connection` on the descriptor.",
  },
  {
    code: "RELKIT_EMAIL_SENDER_MISSING",
    title: "An email has no sender",
    happened:
      "An email was sent through an entry in `providers` and no sender resolved. RelKit takes the sender from `from` on the call, then `from` on the descriptor, then the adapter's `from` option, then the variable `EMAIL_FROM`, and all four were unset or empty. Nothing was sent.",
    fix: "Set `EMAIL_FROM`, or set `from` on the descriptor, the adapter or the call.",
  },
  {
    code: "RELKIT_EMAIL_BATCH_REFUSED",
    title: "A batch does not fit the adapter",
    happened:
      "A `sendBatch` call held more items than the adapter's batch limit, or an item carried attachments or `scheduledAt`, which the adapter's batch does not take. RelKit refused the whole batch before any request, so nothing was sent.",
    fix: "Split the list into batches within the limit, and send items that carry attachments or `scheduledAt` with `send`.",
  },
  {
    code: "RELKIT_EMAIL_ENGINE_NOT_LOADED",
    title: "An email component rendered outside RelKit",
    happened:
      "A component from `relkit/emails`, such as `Button`, rendered before RelKit loaded React Email. The components load it lazily so that importing `relkit/emails` loads no React; RelKit loads it before it renders a template.",
    fix: "Render templates through the email client, with `render` or `send`, or preview them in the Inspector.",
  },
  {
    code: "RELKIT_EMAIL_ENGINE_MISSING",
    title: "The email engine is not installed",
    happened:
      "The application defines an email, and `react`, `react-dom` or `react-email` does not resolve from the project. RelKit renders email templates with React Email, so no email can render or send.",
    fix: "Install the packages the message names with the project's package manager; the message gives the command for the lockfile it found.",
  },
  {
    code: "RELKIT_DEV_SEND_EMAILS_NO_ENTRY",
    title: "--send-emails has no email entry to send through",
    happened:
      "`relkit dev --send-emails` sends emails through the email entry in `providers`, and the application has none. The server did not start.",
    fix: "Add an email entry, such as `providers: { email: { default: resend() } }`, or run `relkit dev` without `--send-emails` to keep emails in the local outbox.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
