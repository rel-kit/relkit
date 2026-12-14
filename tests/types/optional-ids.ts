/** Checks inferred descriptor identities while retaining explicit native graph authoring types. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import {
  defineApp,
  defineBucket,
  defineCache,
  defineEnv,
  defineError,
  defineEvent,
  defineFunction,
  defineJob,
  defineTask,
  defineMiddleware,
  defineRoute,
  defineService,
  defineTool,
  defineTransform,
  http,
} from "relkit";
import { s as z } from "relkit/schema";

const input = z.object({ id: z.string() });
const output = z.object({ ok: z.boolean() });
const target = defineFunction({ input, output, handler: async () => ({ ok: true }) });
const task = defineTask({
  id: "types.optional-task",
  version: "1",
  input,
  output,
  handler: async () => ({ ok: true }),
});

const optionalFunction = defineFunction({ input, output, handler: async () => ({ ok: true }) });
// @ts-expect-error an error's ID is its public code, so it is required
defineError({ data: input, message: "Invalid" });
const optionalError = defineError({ id: "types.invalid", data: input, message: "Invalid" });
const optionalDelayedError = defineError({
  id: "types.retry-later",
  data: input,
  message: "Retry later",
  retry: { kind: "later", afterMs: 1_000 },
});
const optionalRoute = defineRoute({ target });
const optionalMiddleware = defineMiddleware("/orders/*", async (_context, next) => next());
const optionalTransform = defineTransform({ schema: z.string() });
const optionalService = defineService({
  functions: { get: target },
});
const optionalTool = defineTool({
  target,
  description: "Read an order",
  sideEffect: "read",
  approval: "never",
});
const optionalAgent = defineAgent({
  runtime: langchain(),
  input,
  output,
  model: "default",
  instructions: "Answer safely.",
  tools: [optionalTool],
  limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
});

const explicitFunction = defineFunction({
  id: "types.explicit",
  input,
  output,
  handler: async () => ({ ok: true }),
});
const explicitId: "types.explicit" = explicitFunction.id;
const optionalId: string = optionalFunction.id;
const optionalErrorId: string = optionalError.id;
const normalizedErrorRetry: "never" | "later" = optionalError.retry;
const normalizedDelayedErrorRetry: "never" | "later" = optionalDelayedError.retry;
const normalizedDelayedErrorAfterMs: number | undefined = optionalDelayedError.afterMs;
const optionalRouteId: string = optionalRoute.id;
const optionalMiddlewareId: string = optionalMiddleware.id;
const optionalTransformId: string = optionalTransform.id;
const optionalServiceId: string = optionalService.id;
const optionalToolId: string = optionalTool.id;
const optionalAgentId: string = optionalAgent.id;
void explicitId;
void optionalId;
void optionalErrorId;
void normalizedErrorRetry;
void normalizedDelayedErrorRetry;
void normalizedDelayedErrorAfterMs;
void optionalRouteId;
void optionalMiddlewareId;
void optionalTransformId;
void optionalServiceId;
void optionalToolId;
void optionalAgentId;

defineApp({ env: defineEnv({}) });
// An event, bucket or cache in a name-form service takes its ID from its file (design D1).
defineEvent({ version: 1, input: input });
// A job without a name takes its word as its name (TJ-044, design D12).
defineJob({ task });
defineBucket({ visibility: "private" });
defineCache({ key: input, value: output });
