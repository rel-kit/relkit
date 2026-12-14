/**
 * The `dependencies` of middleware and a raw route (design D9): the list form of functions and tasks
 * (design D3), names from `Relkit.Names`, without constants and prompts, which a module imports. The
 * handler receives a client for each declared name, nested by service, and only for the kinds it
 * declares, so reading an undeclared kind is a type error.
 */
import type {
  IsListForm,
  ListClients,
  ListedNames,
  LooseDependencyList,
  DeclaredList,
} from "../functions/dependency-names.types.js";

/** The kinds middleware and a raw route may list.
 * @example const list: DeclaredClientList = { functions: ["orders.authorizeOrder"] };
 */
export type DeclaredClientList = Omit<LooseDependencyList, "constants" | "prompts">;

type DefaultDatabase = Relkit.ApplicationContextRegistry extends {
  readonly database: infer Database;
}
  ? Database
  : Readonly<Record<string, never>>;

/** The default database, present only when `databases` lists `"database"`. */
type DeclaredDatabase<D> =
  "database" extends ListedNames<DeclaredList<D, "databases">>
    ? { readonly database: DefaultDatabase }
    : {};

/** The clients a list of names declares: one per declared kind, nested by service, then word.
 * @example type Clients = DeclaredClients<{ jobs: ["orders.exportOrders"] }>;
 */
export type DeclaredClients<D> =
  IsListForm<D> extends true
    ? Pick<ListClients<D>, keyof D & Exclude<keyof ListClients<D>, "constants" | "prompts">> &
        DeclaredDatabase<D>
    : {};
