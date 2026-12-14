/**
 * Reads how an agent picks its model (design D24) into the one selector the descriptor keeps:
 * `connection: "smart"` is `smart`, and with `model: "gpt-5-mini"` beside it `smart:gpt-5-mini`,
 * which the model profiles read as a model name on the entry's provider. A string `model` alone is
 * the earlier selector and passes unchanged, so the compiler and the runtime see one form.
 */
import type { AgentRuntimeAdapterAny } from "../agent-adapters/index.js";

/**
 * Builds the model selector of an agent from its `connection` and `model`.
 * @param options - The authored `connection` and `model`.
 * @param runtime - The agent's adapter, whose options may hold a model object.
 * @returns The selector, or undefined when the agent names no model.
 * @throws TypeError for a `connection` that is not a bare entry name, a `model` that is not text,
 * or a `connection` beside an adapter's own model.
 */
export function agentModelSelector(
  options: { readonly connection?: unknown; readonly model?: unknown },
  runtime: AgentRuntimeAdapterAny,
): string | undefined {
  const { connection, model } = options;
  if (model !== undefined && typeof model !== "string")
    throw new TypeError(
      "Agent model names a model profile; pass native models through the adapter's options",
    );
  if (connection === undefined) return model;
  if (typeof connection !== "string" || connection.trim() === "" || connection.includes(":"))
    throw new TypeError(
      'Agent connection is a bare providers.ai entry name, such as "smart"; put the model name in model.',
    );
  if ((runtime.options as { readonly model?: unknown } | undefined)?.model !== undefined)
    throw new TypeError(
      "Agent connection names a model entry, but its runtime adapter already has a model.",
    );
  if (model === undefined) return connection;
  if (model.trim() === "" || model.includes(":"))
    throw new TypeError('Agent model beside connection is a model name, such as "gpt-5-mini".');
  return `${connection}:${model}`;
}
