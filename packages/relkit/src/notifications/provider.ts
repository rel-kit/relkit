/**
 * The contract every push adapter implements, published as `relkit/notifications/provider`. It
 * loads no module of the notifications service, so an adapter's runtime stays free of it.
 */
import type { JsonValue } from "../contracts/index.js";
import { defineProviderBehavior, type ProviderBehavior } from "../provider/index.js";
import type { PushAbilities, PushBehavior } from "./provider.types.js";

export type * from "./provider.types.js";
export type * from "./push-client.types.js";
export type * from "./push-entries.types.js";

/** A type-only mark an adapter factory adds to its adapter. It types `channels.push.provider` with
 * the provider's own request fields, and an audience the provider has itself. It has no value at
 * run time.
 * @example type Adapter = FcmAdapter & PushExtras<{ readonly android?: object }, { readonly topic: string }>;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushExtras<Extras, Audience = never> {
  readonly "~pushExtras"?: Extras;
  readonly "~pushAudience"?: Audience;
}

const FLAGS: Readonly<Record<keyof Omit<PushAbilities, "audiences" | "ownedFields">, true>> = {
  groups: true,
  languages: true,
  cancel: true,
  forget: true,
  identity: true,
};
const ADDRESS_KINDS: ReadonlySet<unknown> = new Set(["token", "fid"]);

/**
 * Declares who holds the devices and what else a push adapter can do, as the adapter's behavior.
 * RelKit reads it from the configuration without loading the adapter's runtime, and asks an adapter
 * for nothing it did not declare.
 * @param behavior - The targets, the address kinds for device targets, and the abilities.
 * @returns Behavior for `defineProviderAdapter`, keeping the literal declaration.
 * @throws TypeError for an unknown target, address kind or ability, or a malformed one.
 * @example definePushBehavior({ targets: "device", addresses: ["token"], ownedFields: ["token"] });
 * @experimental Notifications are Labs and can change in any release.
 */
export function definePushBehavior<const Behavior extends PushBehavior>(
  behavior: Behavior,
): ProviderBehavior<Extract<Behavior, JsonValue>> {
  if (behavior === null || typeof behavior !== "object" || Array.isArray(behavior))
    throw new TypeError("A push behavior must be an object.");
  const { targets, addresses, audiences, ownedFields, ...flags } = behavior as PushBehavior;
  assertTargets(targets, addresses);
  if (audiences !== undefined) assertAudiences(audiences);
  if (ownedFields !== undefined && !isNameList(ownedFields))
    throw new TypeError("Push ownedFields must be a list of field names.");
  for (const [name, value] of Object.entries(flags)) {
    if (!Object.hasOwn(FLAGS, name))
      throw new TypeError(
        `"${name}" is not a push ability. Use audiences, groups, languages, cancel, forget, identity or ownedFields.`,
      );
    if (value !== true) throw new TypeError(`Push ability ${name} must be true, or left out.`);
  }
  return defineProviderBehavior(behavior as Extract<Behavior, JsonValue>);
}

function assertTargets(targets: unknown, addresses: unknown): void {
  if (targets !== "device" && targets !== "user")
    throw new TypeError('Push targets must be "device" or "user".');
  if (targets === "user") {
    if (addresses !== undefined)
      throw new TypeError(
        'Push addresses belong to targets: "device"; with "user" the provider holds the devices.',
      );
    return;
  }
  if (
    !Array.isArray(addresses) ||
    addresses.length === 0 ||
    !addresses.every((kind) => ADDRESS_KINDS.has(kind))
  )
    throw new TypeError('Push addresses must list "token", "fid" or both.');
}

function assertAudiences(value: unknown): void {
  const { maxBytes, addressFields } = (value ?? {}) as {
    readonly maxBytes?: unknown;
    readonly addressFields?: unknown;
  };
  if (!Number.isSafeInteger(maxBytes) || (maxBytes as number) < 1)
    throw new TypeError("Push audiences must be { maxBytes }, a positive whole number.");
  if (addressFields !== undefined && !isNameList(addressFields))
    throw new TypeError("Push audiences addressFields must be a list of field names.");
}

function isNameList(value: unknown): boolean {
  return Array.isArray(value) && value.every((name) => typeof name === "string" && name.length > 0);
}
