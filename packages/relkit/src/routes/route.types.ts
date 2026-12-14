import type { DescriptorBase, DescriptorMetadata, MaybePromise } from "../contracts/index.js";
import type { FunctionRefAny } from "../functions/index.js";
import type {
  HttpMethod,
  HttpRequestContentType,
  HttpOverrideMapping,
  HttpRequestMapping,
  HttpRouteRequest,
  HttpResponseMapping,
  UncheckedOverrideInput,
} from "./http-dsl.js";
import type { InferInput, StandardSchemaV1 } from "../schema/index.js";
import type { RouteRateLimit } from "./route-options.js";
import type { RouteResponseFor } from "./route-response.types.js";
import type { DeclaredClientList, DeclaredClients } from "./declared-clients.types.js";
export type * from "./route-response.types.js";

/** A raw HTTP handler receiving the incoming Request.
 * @example const handler: RawHttpHandler = () => new Response("ok");
 */
export type RawHttpHandler = (request: Request) => MaybePromise<Response>;
/** A raw handler with the clients its `dependencies` declare as second argument (design D9).
 * @example const handler: RawHandlerWithClients<{ jobs: ["orders.exportOrders"] }> = async (request, relkit) => …;
 */
export type RawHandlerWithClients<Dependencies> = (
  request: Request,
  relkit: DeclaredClients<Dependencies>,
) => MaybePromise<Response>;
/** Any raw handler: with the request alone, or with the request and its declared clients.
 * @example const handler: RawRouteHandler = () => new Response("ok");
 */
export type RawRouteHandler = (request: Request, relkit: never) => MaybePromise<Response>;
/** The handler type of a raw route: the request alone without `dependencies`. */
export type RawHandlerFor<
  Handler extends RawHttpHandler,
  Dependencies extends DeclaredClientList | undefined,
> = [Dependencies] extends [undefined] ? Handler : RawHandlerWithClients<Dependencies>;
/** Client exposure and operation policy for a route.
 * @example const policy: RouteClientPolicy = { operation: "query" };
 */
export type RouteClientPolicy = false | { readonly operation?: "query" | "mutation" };
/** Native streaming transport formats.
 * @example const format: NativeStreamFormat = "sse";
 */
export type NativeStreamFormat = "sse" | "text" | "bytes";

interface RouteSharedOptions<Id extends string> extends DescriptorMetadata {
  /** Stable route ID; derived from the method and path when omitted. */
  readonly id?: Id;
}

/** The input type of a route's target function. */
type RouteTargetInput<Target> = Target extends {
  readonly input: infer Schema extends StandardSchemaV1;
}
  ? InferInput<Schema>
  : never;
/** The `request` of a route whose target is known: an input mapping, or an override whose keys are
 * fields of the target's input.
 * @example type Request = RouteRequestFor<typeof getOrder>;
 */
export type RouteRequestFor<Target> =
  HttpRequestMapping | HttpOverrideMapping<RouteTargetInput<Target>>;
type UncheckedKeys<Target, Request> =
  Request extends HttpOverrideMapping<UncheckedOverrideInput, infer Fields>
    ? Exclude<keyof Fields, keyof RouteTargetInput<Target>>
    : never;
/** Checks the keys of an override written where the target was not yet known (`defineRoute`):
 * a key that is not a field of the target's input is an error on `request` that names it.
 * @example type Check = RouteOverrideCheck<typeof getOrder, typeof request>;
 */
export type RouteOverrideCheck<Target, Request> = [UncheckedKeys<Target, Request>] extends [never]
  ? unknown
  : { readonly request: { readonly __relkit_not_input_fields: UncheckedKeys<Target, Request> } };

/** Authoring options for a function-backed route.
 * @example type Options = FunctionRouteOptions<"orders.get", typeof getOrder>;
 */
export interface FunctionRouteOptions<
  Id extends string,
  Target extends FunctionRefAny,
  Request extends HttpRouteRequest | undefined = undefined,
> extends RouteSharedOptions<Id> {
  /** The function the route calls with the mapped request. */
  readonly target: Target;
  /** Not allowed with `target`: a route has a target function or a raw handler, not both. */
  readonly handler?: never;
  /** Media type of the request body; set `"multipart/form-data"` to receive file uploads. */
  readonly accept?: HttpRequestContentType;
  /** Explicit mapping from the request to the function's input; replaces the inferred one. */
  readonly request?: Request;
  /** The complete response contract; replaces the responses inferred from the function. */
  readonly responses?: readonly HttpResponseMapping[];
  /** Status of a successful response when the inferred one does not fit, such as `201`. */
  readonly successStatus?: number;
  /** Largest request body in bytes for this route; a larger one is answered `413`. */
  readonly maxBodyBytes?: number;
  /** Limits requests per key in a time window, before input mapping and the function call. */
  readonly rateLimit?: RouteRateLimit;
  /** Time limit of the function call in milliseconds for requests to this route. */
  readonly timeoutMs?: number;
  /** `false` hides the route from the generated client; `operation` sets query or mutation. */
  readonly client?: RouteClientPolicy;
  /** Sends a `streamOf` output in a native format: `"sse"`, `"text"` or `"bytes"`. */
  readonly stream?: { readonly format: NativeStreamFormat };
  /** Sets the success status, headers and cookies from the function's output. */
  readonly response?: RouteResponseFor<Target>;
  /** `"required"` rejects a request without a session with 401, before middleware and the target. */
  readonly auth?: "required";
}

/** Authoring options for a raw HTTP route.
 * @example const options: RawRouteOptions<"health"> = { handler: () => new Response("ok") };
 */
export interface RawRouteOptions<
  Id extends string,
  Handler extends RawHttpHandler = RawHttpHandler,
  Dependencies extends DeclaredClientList | undefined = undefined,
> extends RouteSharedOptions<Id> {
  /** Receives the raw `Request` and returns the `Response`; no function is called. With
   * `dependencies`, its second argument carries the declared clients. */
  readonly handler: RawHandlerFor<Handler, Dependencies>;
  /** Names whose clients the handler receives, bound to the running application and calling as
   * `system`, such as `{ jobs: ["orders.exportOrders"] }`. */
  readonly dependencies?: Dependencies;
  /** Not allowed with `handler`: a route has a raw handler or a target function, not both. */
  readonly target?: never;
}

/** Frozen descriptor for a function-backed route.
 * @example type Route = FunctionRouteDescriptor<"orders.get">;
 */
export interface FunctionRouteDescriptor<
  Id extends string,
  Target extends FunctionRefAny = FunctionRefAny,
  Request extends HttpRouteRequest | undefined = HttpRouteRequest | undefined,
> extends DescriptorBase<"route", Id> {
  readonly method?: HttpMethod;
  readonly path?: string;
  readonly runtimePaths?: readonly string[];
  readonly target: Target;
  readonly accept?: HttpRequestContentType;
  readonly request?: Request;
  readonly responses?: readonly HttpResponseMapping[];
  readonly successStatus?: number;
  readonly maxBodyBytes?: number;
  readonly rateLimit?: RouteRateLimit;
  readonly timeoutMs?: number;
  readonly client?: RouteClientPolicy;
  readonly stream?: { readonly format: NativeStreamFormat };
  readonly response?: RouteResponseFor<Target>;
  readonly auth?: "required";
}

/** Frozen descriptor for a raw HTTP route.
 * @example type Route = RawRouteDescriptor<"health">;
 */
export interface RawRouteDescriptor<
  Id extends string,
  Handler extends RawRouteHandler = RawHttpHandler,
> extends DescriptorBase<"route", Id> {
  readonly method?: HttpMethod;
  readonly path?: string;
  readonly runtimePaths?: readonly string[];
  readonly raw: true;
  readonly handler: Handler;
  /** Names whose clients the handler receives, when the route declares them. */
  readonly dependencies?: DeclaredClientList;
  readonly auth?: {
    readonly kind: "better-auth";
    readonly service: { readonly ref: { readonly kind: "service"; readonly id: string } };
  };
}

/** The options of one `defineRoute` call: those of a function route when the call has a
 * `target`, those of a raw route otherwise. One signature takes both forms, so a mistake in an
 * option is reported on that option.
 * @example type Options = DefineRouteOptions<"orders.get", typeof getOrder, undefined, RawHttpHandler>;
 */
export type DefineRouteOptions<
  Id extends string,
  Target extends FunctionRefAny | undefined,
  Request extends HttpRouteRequest | undefined,
  Handler extends RawHttpHandler,
  Dependencies extends DeclaredClientList | undefined = undefined,
> = [Target] extends [undefined]
  ? RawRouteOptions<Id, Handler, Dependencies>
  : FunctionRouteOptions<Id, Extract<Target, FunctionRefAny>, Request>;

/** The descriptor a `defineRoute` call returns for its form.
 * @example type Route = DefinedRoute<"orders.get", typeof getOrder, undefined, RawHttpHandler>;
 */
export type DefinedRoute<
  Id extends string,
  Target extends FunctionRefAny | undefined,
  Request extends HttpRouteRequest | undefined,
  Handler extends RawHttpHandler,
  Dependencies extends DeclaredClientList | undefined = undefined,
> = [Target] extends [undefined]
  ? RawRouteDescriptor<Id, RawHandlerFor<Handler, Dependencies>>
  : FunctionRouteDescriptor<Id, Extract<Target, FunctionRefAny>, Request>;

/** Union of function-backed and raw route descriptors.
 * @example type Route = RouteDescriptor<"orders.get">;
 */
export type RouteDescriptor<
  Id extends string,
  Target extends FunctionRefAny = FunctionRefAny,
  Request extends HttpRouteRequest | undefined = HttpRouteRequest | undefined,
> = FunctionRouteDescriptor<Id, Target, Request> | RawRouteDescriptor<Id>;
