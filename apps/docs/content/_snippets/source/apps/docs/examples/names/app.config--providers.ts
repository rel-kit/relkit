export default defineApp({
  env,
  cache: { default: redis() },
  providers: {
    ai: {
      smart: langchainModel({ model: "openai:gpt-5" }),
      fast: langchainModel({ model: "openai:gpt-5-mini" }),
    },
    jobs: { default: inngest() },
    email: { default: resend(), marketing: resend() },
  },
});
