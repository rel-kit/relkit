import type { FunctionRefAny } from "../functions/index.js";
import type { ServiceFunctions } from "../services/index.js";
import type { HttpRouteRequest } from "./http-dsl.types.js";
import type {
  FunctionRouteDescriptor,
  FunctionRouteOptions,
  RouteRequestFor,
} from "./route.types.js";

/** Explicit HTTP methods supported by a service route table.
 * @example const method: ServiceRouteMethod = "GET";
 */
export type ServiceRouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
type ServiceFunctionName<Service> = Extract<keyof ServiceFunctions<Service>, string>;
type ServiceFunction<Service, Name extends ServiceFunctionName<Service>> = Extract<
  ServiceFunctions<Service>[Name],
  FunctionRefAny
>;

/** Expanded options selecting one service function.
 * @example type Options = ServiceRouteOptions<"list", typeof list>;
 */
export type ServiceRouteOptions<Name extends string, Target extends FunctionRefAny> = Omit<
  FunctionRouteOptions<string, Target, RouteRequestFor<Target> | undefined>,
  "target"
> & {
  /** Name of the service's public function that this method calls. */
  readonly member: Name;
};

/** Member name or options for a service route.
 * @example type Entry = ServiceRouteEntry<typeof service>;
 */
export type ServiceRouteEntry<Service> = {
  [Name in ServiceFunctionName<Service>]:
    Name | ServiceRouteOptions<Name, ServiceFunction<Service, Name>>;
}[ServiceFunctionName<Service>];

/** Partial HTTP method table for a service.
 * @example type Options = ServiceRoutesOptions<typeof service>;
 */
export type ServiceRoutesOptions<Service> = Partial<
  Readonly<Record<ServiceRouteMethod, ServiceRouteEntry<Service>>>
>;

type EntryName<Entry> = Entry extends string
  ? Entry
  : Entry extends { readonly member: infer Name extends string }
    ? Name
    : never;

type EntryRequest<Entry> = Entry extends {
  readonly request?: infer Request extends HttpRouteRequest | undefined;
}
  ? Request
  : undefined;

/** Type-only record of the method a service route table created a descriptor for. The
 * generated route module checks compare it with the export name, so plain `tsc` rejects
 * `export const { GET: POST } = defineServiceRoutes(...)` without the editor plugin.
 * @example type Marker = ServiceRouteMethodMarker<"GET">;
 */
export interface ServiceRouteMethodMarker<Method> {
  readonly __relkit_service_route_method?: Method;
}

/** Route descriptors inferred from a service route table.
 * @example type Routes = ServiceRoutesResult<typeof service, { GET: "list" }>;
 */
export type ServiceRoutesResult<Service, Options> = Readonly<{
  [Method in keyof Options]: FunctionRouteDescriptor<
    string,
    ServiceFunction<Service, Extract<EntryName<Options[Method]>, ServiceFunctionName<Service>>>,
    EntryRequest<Options[Method]>
  > &
    ServiceRouteMethodMarker<Method>;
}>;
