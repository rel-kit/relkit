// The one job service runs every job; INNGEST_BASE_URL names its address.
// `relkit dev` keeps every email in the local outbox; `--send-emails` and `relkit start` send
// through Resend. Its entry is keyed `email`, so it reads EMAIL_RESEND_API_KEY, then
// RESEND_API_KEY.
// Pushes stay in the local outbox too; `--send-push` and `relkit start` send through Firebase, with
// the FCM_* variables. A notification's path opens under `appUrl`.
providers: {
  jobs: { default: inngest() },
  email: { email: resend() },
  push: { default: fcm({ appUrl: "https://acme.dev" }) },
},
