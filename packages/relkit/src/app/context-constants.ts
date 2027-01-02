/**
 * The application's constants in their two forms: by descriptor, which `dependencies.constants`
 * reads, and flat, which holds each key that one descriptor owns.
 */
import { isEnvRef } from "../config/index.js";
import { nameOfStoredId } from "../contracts/names.js";
import { codedTypeError } from "../diagnostics/failure/index.js";
import { getDescriptorIdentity } from "../invocation/identity.js";
import { recordScopedConstants } from "../invocation/scoped-constants.js";
import type { ConstantResolver, ConstantsDescriptor } from "./context-descriptors.types.js";
import type { ApplicationContextOptions } from "./context-resolver.types.js";

/** One constants descriptor, its stored IDs and its values that need no resolver. */
interface ConstantOwner {
  readonly ids: string[];
  readonly statics: Readonly<Record<string, unknown>>;
}

/** One function constant and the descriptor it belongs to. */
export interface DynamicConstant {
  readonly owner: ConstantOwner;
  readonly key: string;
  readonly resolver: ConstantResolver;
}

/** Every registered constant, ready to be resolved once for each invocation. */
export interface ConstantPlan {
  readonly owners: readonly ConstantOwner[];
  readonly dynamic: readonly DynamicConstant[];
  /** Keys more than one descriptor has, with the stored ID of each of those descriptors. */
  readonly shared: ReadonlyMap<string, readonly string[]>;
}

/**
 * Reads the registered descriptors and finds the keys they share.
 * @param options - Constants descriptors by stored ID, and resolved environment values.
 * @returns The plan `resolvedConstants` completes for each invocation.
 */
export function planConstants(options: ApplicationContextOptions): ConstantPlan {
  const owners = new Map<ConstantsDescriptor, ConstantOwner>();
  const dynamic: DynamicConstant[] = [];
  const keyOwners = new Map<string, string[]>();
  for (const [id, descriptor] of Object.entries(options.constants ?? {})) {
    const known = owners.get(descriptor);
    // One descriptor under two IDs owns its keys once.
    if (known !== undefined) {
      known.ids.push(id);
      continue;
    }

    const entries = Object.entries(descriptor.values);
    const owner: ConstantOwner = {
      // A list finds the descriptor by its own ID, which a direct caller may not use as the key.
      ids: [...new Set([id, getDescriptorIdentity(descriptor)])],
      statics: Object.fromEntries(
        entries
          .filter(([, value]) => typeof value !== "function")
          .map(([key, value]) => [key, isEnvRef(value) ? options.env[value.name] : value]),
      ),
    };
    owners.set(descriptor, owner);

    for (const [key, value] of entries) {
      if (typeof value === "function") dynamic.push({ owner, key, resolver: value });
      keyOwners.set(key, [...(keyOwners.get(key) ?? []), id]);
    }
  }

  return {
    owners: [...owners.values()],
    dynamic,
    shared: new Map([...keyOwners].filter(([, ids]) => ids.length > 1)),
  };
}

/**
 * Builds the constants object of one invocation and records the values of each descriptor for it.
 * @param plan - The registered constants.
 * @param values - The value of each function constant, in the order of `plan.dynamic`.
 * @returns The frozen flat constants object; reading a key that descriptors share throws.
 */
export function resolvedConstants(
  plan: ConstantPlan,
  values: readonly unknown[],
): Readonly<Record<string, unknown>> {
  const resolved = plan.dynamic.map(({ owner, key }, index) => ({
    owner,
    key,
    value: values[index],
  }));
  const own = ([key]: readonly [string, unknown]) => !plan.shared.has(key);
  const flat: Record<string, unknown> = Object.fromEntries([
    ...plan.owners.flatMap(({ statics }) => Object.entries(statics)).filter(own),
    ...resolved.map(({ key, value }) => [key, value] as const).filter(own),
  ]);

  for (const [key, ids] of plan.shared)
    // Not enumerable, so copying or printing the constants does not throw.
    Object.defineProperty(flat, key, {
      get: () => {
        throw sharedConstant(key, ids);
      },
    });

  const scoped = plan.owners.flatMap((owner) => {
    const dynamic = resolved.filter((entry) => entry.owner === owner);
    const ownValues = Object.freeze({
      ...owner.statics,
      ...Object.fromEntries(dynamic.map(({ key, value }) => [key, value])),
    });
    return owner.ids.map((id) => [id, ownValues] as const);
  });

  recordScopedConstants(flat, Object.fromEntries(scoped));
  return Object.freeze(flat);
}

/** The failure of a flat read of a key that several descriptors have. */
function sharedConstant(key: string, ids: readonly string[]): TypeError {
  const names = ids.map(nameOfStoredId);
  // A list takes `<service>.<name>`; an ID without a service cannot be listed.
  const listed = names.find((name) => name.includes("."));
  const owners = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return codedTypeError({
    code: "RELKIT_DUPLICATE_CONSTANT",
    message: `context.constants.${key} is ambiguous: ${owners} each have the key "${key}"`,
    fix: {
      text:
        listed === undefined
          ? `Rename the key "${key}" in one of them.`
          : `Add the one you need to the handler's dependencies, such as constants: ["${listed}"], and read context.constants.${listed}.${key}. A dependency list removes what it does not name, so list everything else the handler uses too.`,
    },
  });
}
