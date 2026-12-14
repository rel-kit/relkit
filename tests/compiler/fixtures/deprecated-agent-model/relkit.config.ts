import { defineApp, defineEnv, envVar } from "relkit/config";
import { langchainModel } from "@relkit/langchain";

export default defineApp({
  id: "deprecated-agent-model",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  providers: { ai: { smart: langchainModel({ model: "openai:gpt-5" }) } },
});
