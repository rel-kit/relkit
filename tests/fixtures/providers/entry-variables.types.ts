/** Types of the provider entry variable scenarios in `entry-variables.ts`. */
import type { resolveProviderConnection } from "relkit/provider";

/** The adapter fields this helper reads. */
export interface EntryAdapter {
  /** The capability the adapter serves, such as `email` or `job`. */
  readonly capability: { readonly id: string };
  /** The variable each connection field reads when no option gives it. */
  readonly variables?: Readonly<Record<string, { readonly name: string }>>;
}

/** One adapter and an option that names one of its variables. */
export interface ProviderEntryVariableCase<Adapter extends EntryAdapter> {
  /** The adapter function called without options, such as `() => resend()`. */
  readonly make: () => Adapter;
  /** The same adapter with one field named by an option, such as `envVar.secret("NEWS_KEY")`. */
  readonly named: () => Adapter;
  /** The field `named` sets, such as `apiKey`. */
  readonly field: string;
  /** The variable that option names, such as `NEWS_KEY`. */
  readonly variable: string;
  /** Other variables the options of `named` name, set so the entry resolves. */
  readonly others?: readonly string[];
  /** The `defineApp` key the entries go in; `providers` when left out. */
  readonly store?: "providers" | "database" | "cache" | "storage";
}

/** The adapter shape connection resolution reads. */
export type ConnectionAdapter = Parameters<typeof resolveProviderConnection>[0];

/** One capability's normalized profiles on the application `defineApp` returns. */
export interface CapabilityProfiles {
  /** The profiles by entry key. */
  readonly profiles: Readonly<Record<string, { readonly adapter: ConnectionAdapter }>>;
}

/** Resolves one entry's connection from the given variable values. */
export type Resolve<Adapter> = (
  entries: Readonly<Record<string, Adapter>>,
  key: string,
  values: Values,
) => Readonly<Record<string, JsonValue>>;

/** The JSON values a resolved connection holds. */
export type JsonValue = ReturnType<typeof resolveProviderConnection>[string];

/** Variable values by name. */
export type Values = Readonly<Record<string, string>>;
