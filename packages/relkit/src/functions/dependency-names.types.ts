/**
 * The list form of `dependencies` (design D3): each kind lists names from `Relkit.Names`, and the
 * handler reads `context.<kind>.<service>.<word>`. A name with no dot is a whole service (D5).
 */
import type { ResolvedConstants, ResolvedPrompt } from "../app/context-descriptors.types.js";
import type { EmailClientFor } from "../emails/typed-client.types.js";
import type { NotificationClientFor } from "../notifications/client.types.js";
import type { PdfClientFor } from "../pdfs/client.types.js";
import type { ChannelClientFor } from "../realtime/channel-client.types.js";
import type {
  AgentClientFor,
  BucketClientFor,
  CacheClientFor,
  DatabaseClientFor,
  EventClientFor,
  FunctionClientFor,
  HookClientFor,
  JobClientFor,
  TaskClientFor,
} from "./client-maps.types.js";
// Declares `Relkit.Names`, so a program that reaches this file through another module has it too.
import type {} from "./runtime-handle.types.js";

/** A name of a registry, or a service that owns at least one of its names. */
type Entry<R> = (keyof R & string) | ServiceOf<keyof R & string>;
type ServiceOf<N> = N extends `${infer S}.${string}` ? S : never;
/**
 * Expands a whole-service entry into the names it gives (design D5). A wrong name, already one error on
 * its string, gives the whole registry, so the handler is not reported a second time.
 */
type Expand<N extends string, R, K> =
  N extends Entry<R>
    ? N extends `${string}.${string}`
      ? N
      : Extract<keyof R & string, `${N}.${string}` & Members<N, K>>
    : keyof R & string;
/**
 * What a whole service gives: the members a list-form service lists for a kind it can list, which is
 * what another service sees; every name of the service otherwise. Types cannot know which file is
 * asking (D6), so inside its own service the entry is typed as from outside; the check and the
 * runtime give every member there. It reads `Relkit.Names.Listed`, which holds names only: reading a
 * service's type would read its members' types, and so a handler's own context, in a cycle.
 */
type Members<S extends string, K> = K extends "functions" | "events" | "tasks" | "jobs"
  ? S extends keyof Relkit.Names.Listed
    ? K extends keyof Relkit.Names.Listed[S]
      ? Relkit.Names.Listed[S][K]
      : never
    : string
  : string;
type WordIn<N, S extends string> = N extends `${S}.${infer W}` ? W : never;

/** A kind's list as declared, read without widening it against the constraint. */
export type DeclaredList<D, K extends string> = K extends keyof D ? D[K] : undefined;
/** The names of a declared list. */
export type ListedNames<L> = L extends readonly (infer E extends string)[] ? E : never;

/** The client of one registered descriptor, by kind. */
interface ClientsByKind<T> {
  readonly functions: FunctionClientFor<T>;
  readonly tasks: TaskClientFor<T>;
  readonly jobs: JobClientFor<T>;
  readonly events: EventClientFor<T>;
  readonly channels: ChannelClientFor<T>;
  readonly buckets: BucketClientFor<T>;
  readonly cache: CacheClientFor<T>;
  readonly agents: AgentClientFor<T>;
  readonly emails: EmailClientFor<T>;
  readonly pdfs: PdfClientFor<T>;
  readonly notifications: NotificationClientFor<T>;
  /** Hooks of an exported service (Labs): `context.hooks.<service>.<name>(input)`. */
  readonly hooks: HookClientFor<T>;
  readonly constants: T extends import("../app/context-descriptors.types.js").ConstantsDescriptor
    ? ResolvedConstants<T>
    : never;
  readonly prompts: T extends import("../app/context-descriptors.types.js").PromptDescriptor
    ? ResolvedPrompt<T>
    : never;
}

/** The registry each kind's names come from. */
interface Registries {
  readonly functions: Relkit.Names.Functions;
  readonly tasks: Relkit.Names.Tasks;
  readonly jobs: Relkit.Names.Jobs;
  readonly events: Relkit.Names.Events;
  readonly channels: Relkit.Names.Channels;
  readonly buckets: Relkit.Names.Buckets;
  readonly cache: Relkit.Names.Caches;
  readonly agents: Relkit.Names.Agents;
  readonly emails: Relkit.Names.Emails;
  readonly pdfs: Relkit.Names.Pdfs;
  readonly notifications: Relkit.Names.Notifications;
  readonly hooks: Relkit.Names.Hooks;
  readonly constants: Relkit.Names.Constants;
  readonly prompts: Relkit.Names.Prompts;
}
type ListKind = keyof Registries;

/** Clients nested by service, then by word; only the declared names are looked up. */
type Nested<L, K extends ListKind> = L extends readonly (infer E extends string)[]
  ? {
      readonly [S in ServiceOf<Expand<E, Registries[K], K>>]: {
        readonly [W in WordIn<Expand<E, Registries[K], K>, S>]: ClientsByKind<
          Registries[K][`${S}.${W}` & keyof Registries[K]]
        >[K];
      };
    }
  : {};

/** The handle's kinds that were keyed by stored ID before they were nested (design D13). */
export type HandleKeyedKind = "cache" | "buckets" | "channels" | "agents";
/** The handle's clients of one kind: every name of the registry, nested by service, then word. */
export type HandleNested<K extends HandleKeyedKind> = Nested<
  readonly (keyof Registries[K] & string)[],
  K
>;
/**
 * The handle's clients of one kind keyed by stored ID. The map is homomorphic, so each key keeps the
 * `@deprecated` note the generated registry gives it.
 */
export type HandleById<M, K extends HandleKeyedKind> = {
  readonly [Id in keyof M]: ClientsByKind<M[Id]>[K];
};

/** Everything a descriptor may use, as lists of names: `context.<kind>.<service>.<word>`. */
export type FunctionDependencyList = {
  readonly [K in ListKind]?: readonly Entry<Registries[K]>[];
} & {
  /** Database services, by name; `"database"` is read at `context.database`. */
  readonly databases?: readonly (keyof Relkit.Names.Databases & string)[];
};

/** The lists as inferred, before their names are checked: inference must not fail on a wrong name,
 * or the context falls back to the constraint and errors spread to the handler. */
export type LooseDependencyList = {
  readonly [K in ListKind | "databases"]?: readonly string[];
};

/** Whether a declaration is the list form: some kind is given as an array. */
export type IsListForm<D> = true extends {
  [K in keyof D]: D[K] extends readonly unknown[] ? true : false;
}[keyof D]
  ? true
  : false;

/** The clients of the list form, nested by service; the default database is apart. */
export type ListClients<D> = {
  readonly [K in ListKind]: Nested<DeclaredList<D, K>, K>;
} & {
  readonly databases: {
    readonly [
      N in Exclude<ListedNames<DeclaredList<D, "databases">>, "database">
    ]: DatabaseClientFor<Relkit.Names.Databases[N & keyof Relkit.Names.Databases]>;
  };
};

type Allowed<K> = K extends ListKind
  ? Entry<Registries[K]>
  : K extends "databases"
    ? keyof Relkit.Names.Databases & string
    : never;

/** Each list with every wrong name replaced by the names it could be, so the one error is on it. */
type Checked<D> = {
  readonly [K in keyof D]: D[K] extends readonly string[] ? CheckList<D[K], Allowed<K>> : D[K];
};
/**
 * Homomorphic over the tuple only while `L` is a type parameter. A wrong name is checked against an
 * object, not a string, so the literal it meets does not reduce the expected type to `never`; the
 * names are spelled out (the mapped type drops the alias) so the error lists them.
 */
type CheckList<L, A> = {
  readonly [I in keyof L]: L[I] extends A
    ? L[I]
    : {
        readonly "is not a name of this kind; the names are": { [N in A & string]: N }[A & string];
      };
};

/** `{}` when every listed name is registered; otherwise the checked lists, reported on the name. */
export type DependencyNameValidation<D> =
  IsListForm<D> extends true
    ? [D] extends [Checked<D>]
      ? {}
      : { readonly dependencies: Checked<D> }
    : {};
