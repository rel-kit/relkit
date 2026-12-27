/**
 * Keeps MikroORM's raw SQL fragments known until the statement that uses them is built. MikroORM
 * finds the fragment of an object key, such as `{ [raw("lower(name)")]: "asc" }`, through a weak
 * map on the key's symbol. On Bun, a symbol that is left only as an object's key can be collected
 * from that map, and the statement then runs without its order or its condition, and without an
 * error. MikroORM also makes such keys itself, so the guard is on its registry and not on a call.
 */

/** MikroORM's registry, shared by every copy of `@mikro-orm/core` in the process. */
const REGISTRY = Symbol.for("@mikro-orm/core/RawQueryFragment.references");
/** Marks a registry that is already guarded, so copies of this module guard it once. */
const GUARDED = Symbol.for("relkit.database.rawFragments");
/** The timer of the process, also where a test replaces the global one with a fake. */
const later = globalThis.setTimeout;

interface Registry {
  readonly set: (key: symbol, fragment: object) => unknown;
  readonly [GUARDED]?: true;
}

/**
 * Holds every raw fragment's key from its creation to a later turn of the event loop. A statement
 * is built in the turn that makes its keys, so none is collected before its use, and none is kept
 * after it. Call it once `@mikro-orm/core` is loaded; another call changes nothing.
 * @throws TypeError when MikroORM no longer has the registry, so an upgrade cannot lose the guard.
 */
export function keepRawFragments(): void {
  const registry = (globalThis as { [REGISTRY]?: Registry })[REGISTRY];
  if (registry === undefined) throw new TypeError("@mikro-orm/core has no raw fragment registry");
  if (registry[GUARDED] === true) return;

  let held: symbol[] = [];
  const set = registry.set.bind(registry);

  Object.defineProperties(registry, {
    [GUARDED]: { value: true },
    set: {
      value: (key: symbol, fragment: object) => {
        if (held.length === 0) later(() => (held = []), 0);
        held.push(key);
        set(key, fragment);
        return registry;
      },
    },
  });
}
