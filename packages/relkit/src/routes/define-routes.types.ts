/**
 * Types of a route map (design D8): `export const routes = defineRoutes({ GET: "orders.getOrder" })`.
 * A method's entry is a function's name, `{ target, …options }` with the options of a function route,
 * or `{ handler, …options }` with the options of a raw route; `ALL` takes a handler only. A target is
 * one of `Relkit.Names.PublicFunctions`, since a route is outside every service (design D6), and its
 * descriptor type is that function's, so the response mapping and the path-input check read its
 * schemas. Before `relkit check` writes the registry, every string is accepted.
 */
import type { FunctionRefAny } from "../functions/index.js";
import type { NameIn, NamedDescriptor } from "../functions/reference-names.types.js";
import type { DependencyNameValidation } from "../functions/dependency-names.types.js";
import type { DeclaredClientList } from "./declared-clients.types.js";
import type { ServiceRouteMethod } from "./define-service-routes.types.js";
import type { HttpRouteRequest } from "./http-dsl.types.js";
import type {
  FunctionRouteDescriptor,
  FunctionRouteOptions,
  RawHttpHandler,
  RawRouteDescriptor,
  RawRouteHandler,
  RawRouteOptions,
  RouteRequestFor,
} from "./route.types.js";

/** A public function's name, for a route map's target. */
export type PublicFunctionName = NameIn<Relkit.Names.PublicFunctions>;

/** The function descriptor a public function's name stands for. */
export type PublicFunctionOf<Name> = NamedDescriptor<
  Relkit.Names.PublicFunctions,
  Name,
  FunctionRefAny
>;

/** The keys of a route map: the HTTP methods and `ALL`, which reaches every method of the path. */
export type RouteMapMethod = ServiceRouteMethod | "ALL";

/** One method's function route, `target` naming the function it calls.
 * @example const entry: RouteMapTargetEntry<"orders.deleteOrder"> = { target: "orders.deleteOrder", successStatus: 202 };
 */
export type RouteMapTargetEntry<Name extends string> = Omit<
  FunctionRouteOptions<
    string,
    PublicFunctionOf<Name>,
    RouteRequestFor<PublicFunctionOf<Name>> | undefined
  >,
  "target"
> & {
  /** The public function the route calls with the mapped request, by name. */
  readonly target: Name;
};

/** A function's name, or a function route that names it; one union member per public function, so
 * the `target` literal selects the options typed by that function. */
export type RouteMapFunctionEntry = {
  readonly [Name in PublicFunctionName]: Name | RouteMapTargetEntry<Name>;
}[PublicFunctionName];

/** One method's raw route: its handler receives the `Request` and returns the `Response`, and with
 * `dependencies` also the declared clients. The ID is derived from the method and path when omitted. */
export type RouteMapHandlerEntry<
  Handler extends RawHttpHandler = RawHttpHandler,
  Dependencies extends DeclaredClientList | undefined = undefined,
> = RawRouteOptions<string, Handler, Dependencies>;

/** One method's entry, its handler typed by that entry's own `dependencies`. */
type EntryFor<Dependencies extends DeclaredClientList | undefined> =
  RouteMapFunctionEntry | HandlerEntryFor<Dependencies>;
type HandlerEntryFor<Dependencies extends DeclaredClientList | undefined> = RouteMapHandlerEntry<
  RawHttpHandler,
  Dependencies
> &
  DependencyNameValidation<NoInfer<Dependencies>>;

/** The dependencies of each method's raw entry, inferred one by one so each handler is typed by its
 * own list. */
export interface RouteMapDependencies {
  readonly GET?: DeclaredClientList | undefined;
  readonly POST?: DeclaredClientList | undefined;
  readonly PUT?: DeclaredClientList | undefined;
  readonly PATCH?: DeclaredClientList | undefined;
  readonly DELETE?: DeclaredClientList | undefined;
  readonly HEAD?: DeclaredClientList | undefined;
  readonly OPTIONS?: DeclaredClientList | undefined;
  readonly ALL?: DeclaredClientList | undefined;
}

/** The entries `defineRoutes` takes, each typed by its method's dependencies.
 * @example type Entries = RouteMapEntries<undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined>;
 */
export type RouteMapEntries<
  Get extends DeclaredClientList | undefined,
  Post extends DeclaredClientList | undefined,
  Put extends DeclaredClientList | undefined,
  Patch extends DeclaredClientList | undefined,
  Delete extends DeclaredClientList | undefined,
  Head extends DeclaredClientList | undefined,
  Options extends DeclaredClientList | undefined,
  All extends DeclaredClientList | undefined,
> = {
  readonly GET?: EntryFor<Get>;
  readonly POST?: EntryFor<Post>;
  readonly PUT?: EntryFor<Put>;
  readonly PATCH?: EntryFor<Patch>;
  readonly DELETE?: EntryFor<Delete>;
  readonly HEAD?: EntryFor<Head>;
  readonly OPTIONS?: EntryFor<Options>;
  /** Every method of the path reaches this handler; a function cannot be a target of `ALL`. */
  readonly ALL?: HandlerEntryFor<All>;
};

/** The map `defineRoutes` takes.
 * @example const map: RouteMapOptions = { GET: "orders.getOrder" };
 */
export type RouteMapOptions = Partial<
  Readonly<
    Record<
      ServiceRouteMethod,
      RouteMapFunctionEntry | RouteMapHandlerEntry<RawHttpHandler, DeclaredClientList | undefined>
    >
  >
> & {
  /** Every method of the path reaches this handler; a function cannot be a target of `ALL`. */
  readonly ALL?: RouteMapHandlerEntry<RawHttpHandler, DeclaredClientList | undefined>;
};

/** The argument check of `defineRoutes`: keys are methods or `ALL`, and a handler entry has only the
 * options of a raw route, so a function route's option beside `handler` is an error on that option.
 * @example type Checked = CheckedRouteMap<{ GET: "orders.getOrder" }>;
 */
export type CheckedRouteMap<Map> = Record<Exclude<keyof Map, RouteMapMethod>, never> & {
  readonly [Method in keyof Map]: Map[Method] extends { readonly handler: RawRouteHandler }
    ? Record<Exclude<keyof Map[Method], keyof RouteMapHandlerEntry>, never>
    : unknown;
};

type EntryTarget<Entry> = Entry extends string
  ? Entry
  : Entry extends { readonly target: infer Name extends string }
    ? Name
    : never;

type EntryRequest<Entry> = Entry extends {
  readonly request?: infer Request extends HttpRouteRequest | undefined;
}
  ? Request
  : undefined;

/** The route descriptors a route map gives, one per method, typed by its entry.
 * @example type Routes = RouteMapResult<{ GET: "orders.getOrder" }>;
 */
export type RouteMapResult<Map> = Readonly<{
  [Method in keyof Map]: Map[Method] extends {
    readonly handler: infer Handler extends RawRouteHandler;
  }
    ? RawRouteDescriptor<string, Handler>
    : FunctionRouteDescriptor<
        string,
        PublicFunctionOf<EntryTarget<Map[Method]>>,
        EntryRequest<Map[Method]>
      >;
}>;
