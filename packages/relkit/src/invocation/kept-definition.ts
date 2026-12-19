/**
 * What a descriptor was defined with (design D8, Labs): each member factory keeps its own function and
 * the options it was given, keyed by the descriptor it returned, so `importService` can define an
 * instance of the member again under another name. A copied object would keep closures over the
 * original (a task's `trigger`, an error's class) and miss what a factory does not keep as a field
 * (an agent's runtime adapter). The store is shared across package copies and never changes a
 * descriptor's shape.
 */
import { Effect } from "effect";
import { sharedAcrossCopies } from "./package-identity.js";

/**
 * A member factory and the options one descriptor was defined with.
 * @experimental
 */
export interface KeptDefinition {
  /** The factory, such as `defineFunction`. */
  readonly define: (options: never) => object;
  /** The options as the author wrote them. */
  readonly options: Readonly<Record<string, unknown>>;
}

const kept = sharedAcrossCopies("kept-definitions@1", () => new WeakMap<object, KeptDefinition>());

/**
 * Keeps how a descriptor was defined; a factory calls it on what it returns.
 * @param descriptor - The defined descriptor.
 * @param define - The factory that defined it.
 * @param options - The options it was given.
 * @returns The descriptor.
 * @experimental
 */
export function keepDefinition<Descriptor extends object>(
  descriptor: Descriptor,
  define: (options: never) => object,
  options: unknown,
): Descriptor {
  if (options !== null && typeof options === "object")
    kept.set(descriptor, { define, options: options as Readonly<Record<string, unknown>> });
  return descriptor;
}

/**
 * How a descriptor was defined.
 * @param descriptor - A descriptor made by a member factory.
 * @returns Its factory and options; undefined for one made otherwise.
 * @experimental
 */
export function keptDefinitionOf(descriptor: object): KeptDefinition | undefined {
  return kept.get(descriptor);
}

/**
 * An Effect member factory that keeps how each descriptor was defined, as its plain form does, so a
 * member made with either form can be imported.
 * @param factory - The Effect factory, such as `defineFunctionEffect`.
 * @param define - Gives the plain factory that defines an instance again, read on each call.
 * @returns The factory, with the same type.
 * @experimental
 */
export function keepingDefinitions<
  Factory extends (options: never) => Effect.Effect<object, unknown, unknown>,
>(factory: Factory, define: () => (options: never) => object): Factory {
  const keeping = (options: never) =>
    Effect.map(factory(options), (descriptor) => keepDefinition(descriptor, define(), options));
  return keeping as unknown as Factory;
}
