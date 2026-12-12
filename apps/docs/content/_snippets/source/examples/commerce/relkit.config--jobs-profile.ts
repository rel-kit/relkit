// The one job service runs every job; INNGEST_BASE_URL names its address.
// `relkit dev` keeps every email in the local outbox; `--send-emails` and `relkit start` send
// through Resend with RESEND_API_KEY.
providers: { default: inngest(), email: resend() },
