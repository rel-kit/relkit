/**
 * A job's name when it declares none (TJ-044, design D12): the job takes its word. With an `id`,
 * the word is the `id`'s last segment in camelCase (`orders.nightly-export` gives `nightlyExport`).
 * Without either, the word is the file's, which only the compiler knows: the job's ID stays unbound
 * until the generated manifest binds it to that word, and `name` reads the bound ID; before that,
 * `name` is undefined, as `JobIdentity.name` says.
 */
import { descriptorWord, normalizeId } from "../contracts/index.js";
import {
  createUnboundIdentity,
  getDescriptorIdentity,
  isUnboundIdentityValue,
} from "../invocation/identity-resolve.js";
import { validateJobName } from "./job-name.js";

/** A job's name and ID, before its descriptor is built. */
export interface JobIdentity {
  /** The declared name or the word of the `id`; undefined until the manifest binds the ID. */
  readonly name: string | undefined;
  readonly id: string;
}

/**
 * Resolves a job's name and ID from its options.
 * @param name - The declared `name`, if any.
 * @param id - The declared `id`, if any.
 * @returns The name (validated as a job name) and the ID, which defaults to the name.
 * @throws TypeError when the declared name, or the word of the `id`, is not a valid job name.
 */
export function jobIdentity(name: unknown, id: unknown): JobIdentity {
  const declared = name === undefined ? wordOfId(id) : name;
  const valid = declared === undefined ? undefined : validateJobName(declared as string);
  return { name: valid, id: normalizeId(String(id ?? valid ?? createUnboundIdentity())) };
}

/** The word of a declared `id`, or undefined without one. */
function wordOfId(id: unknown): string | undefined {
  if (id === undefined) return undefined;
  return descriptorWord({ id: normalizeId(String(id)), file: "" });
}

/**
 * Gives a job without a name the getter that reads its bound ID, which is its word.
 * @param descriptor - The job descriptor, before it is frozen.
 * @param name - The resolved name; nothing is changed when it is known.
 */
export function defineWordName(
  descriptor: Record<string, unknown>,
  name: string | undefined,
): void {
  if (name !== undefined) {
    descriptor.name = name;
    return;
  }
  Object.defineProperty(descriptor, "name", {
    enumerable: true,
    get: () => {
      const id = getDescriptorIdentity(descriptor as object & { readonly id?: unknown });
      return isUnboundIdentityValue(id) ? undefined : id;
    },
  });
}
