import {
  createDescriptorBase,
  deepFreeze,
  isRef,
  canCarryStandardSchema,
} from "../contracts/index.js";
import type { FunctionRefAny } from "../functions/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import { assertRouteRequestValue } from "./http-dsl-mapping-validation.js";
import { assertResponseValue } from "./http-dsl-response-validation.js";
import type {
  HttpMethod,
  HttpRequestContentType,
  HttpRouteRequest,
  HttpResponseMapping,
} from "./http-dsl.types.js";
import { copyRateLimitValue, positiveValue, successStatusValue } from "./route-options.js";
import { readRegistrationValue } from "./route-auth.js";
import { declaredClientList } from "./declared-clients.js";
import { copyClientValue, copyStreamValue } from "./route-client.js";
import { RouteInputError } from "./route-observability.js";
import type {
  FunctionRouteDescriptor,
  FunctionRouteOptions,
  RawRouteDescriptor,
  RawRouteOptions,
  RouteDescriptor,
} from "./route.types.js";

/** Validates route options before acquiring an unbound identity.
 * @param options - Function or raw route authoring options.
 * @returns A builder that creates the frozen descriptor with a resolved ID.
 * @throws RouteInputError for invalid route inputs.
 * @example prepareRouteValue({ target })("orders.get");
 */
export function prepareRouteValue(
  options:
    | FunctionRouteOptions<string, FunctionRefAny, HttpRouteRequest | undefined>
    | RawRouteOptions<string>,
): (id: string) => RouteDescriptor<string> {
  if (!isRecord(options)) throw new RouteInputError("Route options must be an object");
  if (hasOwn(options, "handler")) {
    const raw = options as RawRouteOptions<string>;
    if (typeof raw.handler !== "function" || hasOwn(raw, "target"))
      throw new RouteInputError("Raw routes require only a handler");
    return (id) => rawRoute(raw, id);
  }
  const route = options as FunctionRouteOptions<
    string,
    FunctionRefAny,
    HttpRouteRequest | undefined
  >;
  if (!isFunctionTarget(route.target))
    throw new RouteInputError("Route target must be a function reference");
  const fields = functionRouteFields(route, route.target.output);
  return (id) =>
    deepFreeze({
      ...createDescriptorBase("route", id, route),
      ...fields,
      target: route.target,
    }) as FunctionRouteDescriptor<string>;
}

/**
 * Validates and copies the options of a function route other than its target, in descriptor order.
 * A route map that names its target passes no output: the function is bound later, and
 * `relkit check` compares a stream format with its output instead.
 * @param route - Function route options; the target is not read.
 * @param output - The target's output schema, when the target is imported.
 * @returns The copied fields, `method` and `path` included only when written.
 * @throws RouteInputError for invalid route inputs.
 */
export function functionRouteFields(
  route: Omit<FunctionRouteOptions<string, FunctionRefAny, HttpRouteRequest | undefined>, "target">,
  output: StandardSchemaV1 | undefined,
): Readonly<Record<string, unknown>> {
  if (route.request !== undefined) assertRouteRequestValue(route.request);
  const responses = copyResponses(route.responses);
  const accept = requestContentType(route.accept);
  const timeoutMs = positiveValue(route.timeoutMs, "timeoutMs");
  const maxBodyBytes = positiveValue(route.maxBodyBytes, "maxBodyBytes");
  const status = successStatusValue(route.successStatus);
  const rateLimit = copyRateLimitValue(route.rateLimit);
  const client = copyClientValue(route.client);
  const stream = copyStreamValue(route.stream, output);
  if (route.response !== undefined && typeof route.response !== "function")
    throw new RouteInputError("Route response must be a function of the target's output");
  if (route.auth !== undefined && route.auth !== "required")
    throw new RouteInputError('Route auth must be "required"');
  const legacy = route as typeof route & {
    readonly method?: HttpMethod;
    readonly path?: string;
  };
  return {
    // Retained only so the compiler can emit a source-located migration diagnostic.
    ...(legacy.method === undefined ? {} : { method: legacy.method }),
    ...(legacy.path === undefined ? {} : { path: legacy.path }),
    ...(accept === undefined ? {} : { accept }),
    ...(route.request === undefined ? {} : { request: route.request }),
    ...(responses === undefined ? {} : { responses }),
    ...(status === undefined ? {} : { successStatus: status }),
    ...(maxBodyBytes === undefined ? {} : { maxBodyBytes }),
    ...(rateLimit === undefined ? {} : { rateLimit }),
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    ...(client === undefined ? {} : { client }),
    ...(stream === undefined ? {} : { stream }),
    ...(route.response === undefined ? {} : { response: route.response }),
    ...(route.auth === undefined ? {} : { auth: route.auth }),
  };
}

function rawRoute(options: RawRouteOptions<string>, id: string): RawRouteDescriptor<string> {
  const base = createDescriptorBase("route", id, options);
  const registration = readRegistrationValue(options.handler);
  const declared = options as { readonly dependencies?: unknown };
  const dependencies =
    declared.dependencies === undefined ? undefined : declaredClientList(declared.dependencies);
  if (hasOwn(options, "auth"))
    throw new RouteInputError(
      'The Better Auth route no longer lists protected paths; set auth: "required" on each route that needs a session.',
    );
  return deepFreeze({
    ...base,
    raw: true as const,
    handler: options.handler,
    ...(dependencies === undefined ? {} : { dependencies }),
    ...(registration === undefined
      ? {}
      : {
          auth: {
            kind: "better-auth" as const,
            service: { ref: registration.service.ref },
          },
        }),
  });
}

function requestContentType(value: unknown): HttpRequestContentType | undefined {
  if (value === undefined) return undefined;
  if (value === "application/json" || value === "multipart/form-data") return value;
  throw new RouteInputError('Route accept must be "application/json" or "multipart/form-data"');
}

function copyResponses(
  values: readonly HttpResponseMapping[] | undefined,
): readonly HttpResponseMapping[] | undefined {
  if (values === undefined) return undefined;
  if (!Array.isArray(values) || values.length === 0)
    throw new RouteInputError("A route needs one response mapping");
  const ids = new Set<string>();
  const result = values.map((value) => {
    const response = assertResponseValue(value);
    if (ids.has(response.id))
      throw new RouteInputError(`Duplicate route response "${response.id}"`);
    ids.add(response.id);
    return response;
  });
  return Object.freeze(result);
}

function isFunctionTarget(value: unknown): value is FunctionRefAny {
  return (
    isRecord(value) &&
    value.invocationMode !== "event-only" &&
    isRef(value.ref, "function") &&
    isSchema(value.input) &&
    isSchema(value.output)
  );
}
function isSchema(value: unknown): value is StandardSchemaV1 {
  return (
    canCarryStandardSchema(value) &&
    isRecord(value["~standard"]) &&
    value["~standard"].version === 1 &&
    typeof value["~standard"].validate === "function"
  );
}
function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
function isRecord(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
