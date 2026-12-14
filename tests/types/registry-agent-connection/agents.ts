/** An agent names its `providers.ai` entry with `connection` (design D24); `model` beside it is a
 * model name. The earlier selector keeps working; an adapter's own model takes no `connection`. */
import { aiSdk } from "@relkit/ai-sdk";
import { langchain } from "@relkit/langchain";
import { defineAgent } from "relkit/agents";
import { s } from "relkit/schema";

const portable = {
  input: s.object({ message: s.string() }),
  output: s.object({ answer: s.string() }),
  instructions: "Answer.",
  tools: [],
  limits: { maxSteps: 2, maxToolCalls: 2, timeoutMs: 1_000 },
} as const;

// An agent names its entry, and keeps its threads in a cache entry.
defineAgent({ runtime: aiSdk(), connection: "smart", state: "agents", ...portable });
// A model override beside the entry.
defineAgent({ runtime: langchain(), connection: "smart", model: "gpt-5-mini", ...portable });
// The earlier option keeps working.
defineAgent({ runtime: aiSdk(), model: "fast", ...portable });
defineAgent({ runtime: aiSdk(), model: "fast:gpt-5-mini", ...portable });
// A model object in the adapter's options is unchanged.
declare const chatModel: { readonly invoke: (input: string) => Promise<string> };
defineAgent({ runtime: langchain({ model: chatModel }), ...portable });

// An entry and a model in one string.
// @ts-expect-error connection is a bare entry name
defineAgent({ runtime: aiSdk(), connection: "smart:gpt-5-mini", ...portable });
// An entry that is not a model.
// @ts-expect-error connection names a providers.ai entry
defineAgent({ runtime: aiSdk(), connection: "transactional", ...portable });
// A bare model name without connection is not an entry.
// @ts-expect-error model alone names an entry
defineAgent({ runtime: aiSdk(), model: "gpt-5-mini", ...portable });
// `connection` beside an adapter's own model.
// @ts-expect-error the adapter already has a model
defineAgent({ runtime: langchain({ model: chatModel }), connection: "smart", ...portable });
