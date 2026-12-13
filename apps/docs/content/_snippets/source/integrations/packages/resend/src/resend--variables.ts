const connectionContract = defineConnectionContract({
  apiKey: { sensitive: true, authoredValue: "fallback" },
  from: { required: false },
  timeout: { required: false },
});
const optionKeys = new Set(["apiKey", "from", "timeout"]);

/**
 * The variable an entry reads for the API key when no option gives it.
 * @experimental Emails are Labs and can change in any release.
 */
export const resendVariables = {
  apiKey: { name: "RESEND_API_KEY", type: "secret-string" },
} as const;
