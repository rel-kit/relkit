import type { JsonValue } from "../contracts/index.js";

/** Named values; application environment is not a fallback. */
export interface ProviderBindingValueSources {
  readonly values?: Readonly<Record<string, JsonValue>>;
}

/** Frozen provider behavior and validated resolved connection values. */
export interface ResolvedProviderBindingConfiguration {
  readonly behavior: JsonValue;
  readonly connection: Readonly<Record<string, JsonValue>>;
}
