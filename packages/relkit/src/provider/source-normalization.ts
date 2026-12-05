import { deepFreeze } from "../contracts/index.js";
import { Effect } from "effect";
import { ProviderInputError } from "./provider-compat-errors.js";
import { providerSerializeJson } from "./protocol-builder-utils.js";
import {
  observeProvider,
  providerCalculation,
  runProvider,
  type ProviderError,
} from "./provider-observability.js";
import { assertAdapter, assertConnected, isAdapter, isRecord } from "./source-validation.js";
import type {
  NormalizedProviderSource,
  ProviderAdapter,
  ProviderSourceInput,
} from "./protocol.types.js";
/** Normalize any provider source in an Effect.
 * @param input - Adapter descriptor.
 * @returns An Effect with a frozen source or tagged validation error.
 * @example Effect.runSync(normalizeProviderSourceEffect(adapter));
 */
export function normalizeProviderSourceEffect<const Adapter extends ProviderAdapter>(
  input: ProviderSourceInput<Adapter>,
): Effect.Effect<NormalizedProviderSource<Adapter>, ProviderError> {
  return observeProvider(
    "source.normalize",
    providerCalculation("INVALID_DESCRIPTOR", () => normalizeProviderSourceCore(input)),
  );
}
/** Normalize a provider source synchronously.
 * @param input - Adapter descriptor.
 * @returns A frozen normalized source.
 * @throws TypeError for invalid descriptors, nested wrappers, or missing values.
 * @example normalizeProviderSource(adapter);
 */
export function normalizeProviderSource<const Adapter extends ProviderAdapter>(
  input: ProviderSourceInput<Adapter>,
): NormalizedProviderSource<Adapter> {
  return runProvider(normalizeProviderSourceEffect(input));
}
/** Pure normalization shared by observed source and profile operations.
 * @param input - Adapter descriptor.
 * @returns Frozen normalized source.
 * @throws TypeError for invalid descriptors or missing required values.
 * @example normalizeProviderSourceCore(adapter);
 */
export function normalizeProviderSourceCore<const Adapter extends ProviderAdapter>(
  input: ProviderSourceInput<Adapter>,
): NormalizedProviderSource<Adapter> {
  if (isRecord(input) && input.kind === "provider-adapter") {
    assertAdapter(input);
    assertConnected(input);
    return normalized(input);
  }
  const wrapped: unknown = isRecord(input) ? (input as Record<string, unknown>).adapter : undefined;
  if (isRecord(wrapped)) assertAdapter(wrapped);
  if (!isAdapter(wrapped))
    throw new ProviderInputError("Provider source wrappers cannot be nested");
  throw new ProviderInputError("Invalid provider source descriptor");
}
function normalized<Adapter extends ProviderAdapter>(
  adapter: Adapter,
): NormalizedProviderSource<Adapter> {
  return frozen({
    kind: "normalized-provider-source",
    adapter,
    source: { kind: "connected" },
  }) as NormalizedProviderSource<Adapter>;
}
function frozen<Value>(value: Value): Value {
  return deepFreeze(JSON.parse(providerSerializeJson(value)) as Value);
}
