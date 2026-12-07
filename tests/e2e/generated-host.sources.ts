/** Controlled public SDK source for browser AI/realtime validation, using an offline native model and a Redis cache entry. */
export const generatedBrowserSources = {
  "src/services/validation/service.ts": `/** Owns the controlled validation channel beneath a useful native service boundary. */
import { defineService } from "relkit/services";
import ping from "./functions/ping.function.js";
export default defineService({ functions: { ping } });
`,
  "src/services/validation/functions/ping.function.ts": `/** Useful function retains an explicit compiler-resolvable native identity. */
import { defineFunction } from "relkit/functions";
import { z } from "relkit/schema";
export default defineFunction({ id: "validation.ping", input: z.object({}), output: z.string(), handler: async () => "ready" });
`,
  "relkit.config.ts": `/** One Redis entry serves the channels and agent threads of the browser acceptance application. */
import { defineApp, defineEnv } from "relkit/config";
import { redis } from "@relkit/redis";
export default defineApp({ id: "browser-generated-host", env: defineEnv({}),
  cache: { default: redis() },
});
`,
  "src/services/hello/agents/consumer.agent.ts": `/** Public offline agent whose declared input is validated before model execution. */
import { defineAgent } from "@relkit/langchain";
import { z } from "relkit/schema";
import { FakeToolCallingModel } from "langchain";
export default defineAgent({ id: "hello.consumer",
  input: z.object({ message: z.string().min(1) }), output: z.object({ answer: z.string() }),
  model: new FakeToolCallingModel({ toolCalls: [[{ name: "relkit_output", args: { value: { answer: "Offline response" } }, id: "offline-output" }]] }),
  instructions: "Return the controlled offline response", tools: [], state: "default",
  client: { public: true }, limits: { maxSteps: 2, maxToolCalls: 1, timeoutMs: 5000 },
});
`,
  "src/services/validation/channels/validation.channel.ts": `/** Public channel rejects non-string partitions through the original realtime contract. */
import { defineChannel } from "relkit/realtime";
import { z } from "relkit/schema";
export default defineChannel({ id: "validation.feed", params: z.object({ topic: z.string() }),
  events: { posted: z.object({ message: z.string() }) }, client: { public: true },
});
`,
} as const;
