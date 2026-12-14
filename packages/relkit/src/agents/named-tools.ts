/**
 * An agent's tool given by name (design D10). The entry keeps the name under `name`, which the
 * compiler reads to resolve the tool node an import gives, and reads `ref` through a getter: the bound
 * tool's reference once the generated manifest binds it, so a runtime adapter finds the tool by its
 * stored ID; before that, a reference whose ID is the name itself, as a name nothing has bound stands
 * for itself in a dependency list.
 */
import { namedDescriptorLookup } from "../invocation/descriptor-names.js";
import { getDescriptorIdentity } from "../invocation/identity-resolve.js";

/** One tool entry of an agent: the reference a runtime adapter reads, and the name as written. */
export interface NamedToolEntry {
  readonly name: string;
  readonly ref: { readonly kind: "tool"; readonly id: string };
}

/**
 * Builds the frozen entry of a tool listed by name.
 * @param name - The tool's name, such as `orders.lookupOrder`.
 * @returns The entry; its `ref` follows the bind.
 */
export function namedToolEntry(name: string): NamedToolEntry {
  const lookup = namedDescriptorLookup("tool", name);
  const entry = { name };
  Object.defineProperty(entry, "ref", {
    enumerable: true,
    get: () => {
      const tool = lookup();
      const id = tool === undefined ? name : getDescriptorIdentity(tool);
      return Object.freeze({ kind: "tool" as const, id });
    },
  });
  return Object.freeze(entry) as NamedToolEntry;
}
