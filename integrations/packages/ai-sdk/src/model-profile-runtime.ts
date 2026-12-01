/** Runtime registration of the AI SDK model profile provider: resolves an agent's profile to its bound model ID. */
import type { RuntimeProviderContext, RuntimeProviderRegistration } from "relkit/provider";

/** Registry value an AI SDK agent run reads its model from. */
export interface AiSdkModelRegistry {
  /**
   * @param selector - The agent's `model` value; `profile:name` replaces the bound model name and
   * keeps its provider.
   * @returns The bound model identity and the model ID the AI SDK resolves.
   */
  readonly resolveModel: (selector?: string) => { readonly id: string; readonly model: string };
}

/**
 * Creates the registry for one bound profile.
 * @param context - The profile's connection, which holds the bound model ID.
 * @returns The registry an AI SDK agent run reads its model from.
 * @example createAiSdkModelRegistry({ connection: { model: "openai/gpt-5" }, profile: "default" });
 */
export function createAiSdkModelRegistry(
  context: Pick<RuntimeProviderContext, "connection" | "profile">,
): AiSdkModelRegistry {
  const bound = context.connection.model;
  if (typeof bound !== "string") throw new TypeError("The model profile has no bound model");
  const prefix = /^[\w.-]+[/:]/u.exec(bound)?.[0] ?? "";
  return Object.freeze({
    resolveModel: (selector?: string) => {
      const separator = selector?.indexOf(":") ?? -1;
      const override = separator < 0 ? "" : selector!.slice(separator + 1);
      const id = override === "" ? bound : `${prefix}${override}`;
      return { id, model: id };
    },
  });
}

/** Registers the AI SDK model registry for the `model` capability. */
export const aiSdkModelRegistration: RuntimeProviderRegistration = Object.freeze({
  capability: "model",
  adapterId: "ai-sdk-model",
  protocolVersion: 1,
  create: (context: RuntimeProviderContext) => ({ value: createAiSdkModelRegistry(context) }),
});
