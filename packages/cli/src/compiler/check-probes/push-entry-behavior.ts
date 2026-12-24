/** Which `providers.push` entry sends a notification, and what its adapter declares, for the checks. */
import {
  providerMaps,
  pushOf,
  requestedProviderProfile,
  selectedProviderProfile,
} from "../normalize-graph-app.js";
import type { NormalizedDescriptor } from "../normalize-types.js";
import { isRecord } from "../normalize-utils-values.js";

/** The entry of a push. */
export interface PushEntryBehavior {
  /** Its key in `providers.push`. */
  readonly entry: string;
  /** What its adapter declares with `definePushBehavior`. */
  readonly behavior: Readonly<Record<string, unknown>>;
}

/**
 * The entry that sends a notification, with its behavior.
 * @param application - The evaluated application; undefined without one.
 * @param notification - The normalized notification.
 * @returns The entry; undefined for a notification without push, and where no entry is selected.
 * @experimental Notifications are Labs and can change in any release.
 */
export function pushEntryBehaviorOf(
  application: unknown,
  { kind, value }: NormalizedDescriptor,
): PushEntryBehavior | undefined {
  if (!isRecord(application) || !isRecord(value) || pushOf(value) === undefined) return undefined;
  const entry = selectedProviderProfile(application, "push", requestedProviderProfile(kind, value));
  const profiles = new Map(providerMaps(application)).get("push");
  const profile = entry !== undefined && isRecord(profiles) ? profiles[entry] : undefined;
  const adapter = isRecord(profile) ? profile["adapter"] : undefined;
  const behavior = isRecord(adapter) ? adapter["behavior"] : undefined;
  const declared = isRecord(behavior) ? behavior["value"] : undefined;
  return entry !== undefined && isRecord(declared) ? { entry, behavior: declared } : undefined;
}
