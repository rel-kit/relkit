import { deepFreeze, serializeJson, type JsonValue } from "../contracts/index.js";
import type { ProviderBindingNode } from "../graph/index.js";
import {
  resolveProviderConnection,
  type BindingValueRef,
  type BindingValueType,
  type ProviderConnectionValues,
} from "../provider/index.js";
import { observeExecution } from "../runtime-effect/index.js";
import { Effect } from "effect";
import { engineTry, runEngineSync } from "./engine-runtime.js";
import type {
  ProviderBindingValueSources,
  ResolvedProviderBindingConfiguration,
} from "./provider-binding-resolution.types.js";
export type {
  ProviderBindingValueSources,
  ResolvedProviderBindingConfiguration,
} from "./provider-binding-resolution.types.js";

/** Resolve and freeze explicit provider connection values synchronously.
 * @returns Frozen behavior and resolved explicit connection values.
 * @param binding - Verified provider or native task binding.
 * @param sources - Explicit connection values grouped by authority.
 */
export function resolveProviderBindingConfiguration(
  binding: ProviderBindingNode,
  sources: ProviderBindingValueSources = {},
): ResolvedProviderBindingConfiguration {
  return runEngineSync(resolveProviderBindingConfigurationEffect(binding, sources));
}

/** Resolve and freeze explicit provider connection values synchronously.
 * @param binding - Provider binding with declared connection fields.
 * @param sources - Explicit named values; application environment is not a fallback.
 * @returns A lazy Effect yielding frozen provider configuration or the native connection validation error.
 */
export const resolveProviderBindingConfigurationEffect = Effect.fn(
  "Engine.resolveProviderBindingConfiguration",
)((binding: ProviderBindingNode, sources: ProviderBindingValueSources = {}) =>
  observeExecution(
    "engine",
    "resolveProviderBindingConfiguration",
    engineTry((): ResolvedProviderBindingConfiguration => {
      const connection: Record<string, ProviderConnectionValues[string]> = {
        ...binding.adapter.connection,
      };
      for (const named of binding.namedValues) {
        connection[named.field] = {
          kind: "binding-value-ref",
          name: named.name,
          type: named.type as BindingValueType,
          sensitive: named.sensitive,
          ...(named.fallback === undefined ? {} : { fallback: named.fallback }),
        } as BindingValueRef;
      }
      const resolved = resolveProviderConnection(
        {
          capability: { id: binding.capability },
          connectionContract: { fields: binding.adapter.connectionContract },
          connection,
        },
        {
          bindingId: binding.id,
          profile: binding.profile,
          ...(sources.values === undefined ? {} : { values: sources.values }),
        },
      );
      return frozen({ behavior: binding.adapter.behavior, connection: resolved });
    }),
  ),
);

/** Clone validated JSON configuration and recursively freeze it.
 * @typeParam Value - Configuration value preserved by freezing.
 * @returns A JSON-safe, deeply frozen clone.
 * @param value - Native value being validated or projected.
 */
function frozen<Value>(value: Value): Value {
  return deepFreeze(JSON.parse(serializeJson(value)) as Value);
}
