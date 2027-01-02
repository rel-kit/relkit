/** The application's prompts in their two forms: by export name, and by stored ID for lists. */
import { getDescriptorIdentity } from "../invocation/identity.js";
import { recordScopedPrompts } from "../invocation/scoped-prompts.js";
import type { PromptDescriptor, PromptValue } from "./context-descriptors.types.js";

/**
 * Builds the prompts object every handler context carries and records each prompt by stored ID.
 * @param descriptors - Prompt descriptors by export name.
 * @returns The frozen values by export name.
 */
export function resolvedPrompts(
  descriptors: Readonly<Record<string, PromptDescriptor>>,
): Readonly<Record<string, PromptValue>> {
  const prompts = Object.freeze(
    Object.fromEntries(Object.entries(descriptors).map(([key, { value }]) => [key, value])),
  );
  recordScopedPrompts(
    prompts,
    new Map(
      Object.values(descriptors).map((descriptor) => [
        getDescriptorIdentity(descriptor),
        descriptor.value,
      ]),
    ),
  );
  return prompts;
}
