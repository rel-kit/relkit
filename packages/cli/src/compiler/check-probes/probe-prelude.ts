/** Type-level rules the project's compiler evaluates; one source text, written beside the probes. */

/** Module name of the prelude inside the probe directory. */
export const PROBE_PRELUDE = "relkit-probes";
/** Most unsupported names reported for a module whose names are not written in it. */
export const NAME_SLOTS = 40;

/**
 * The rules mirror `routeModuleFindings` and `eventSourceDiagnosticsEffect`, which read the same
 * facts from a TypeScript program where one exists. A rejected probe prints its verdict literal.
 */
export const PROBE_PRELUDE_SOURCE = `
type Methods = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS" | "ALL";
type IsAny<T> = 0 extends 1 & T ? true : false;
type IsNever<T> = [T] extends [never] ? true : false;
/** Declared property names, without index signatures, as \`Type.getProperty\` finds them. */
type Keys<T> = IsAny<T> extends true ? never : IsNever<T> extends true ? never : keyof {
  [P in keyof T as string extends P ? never : number extends P ? never : symbol extends P ? never : P]: 0;
};
type Is<T, Literal> = IsAny<T> extends true ? false : IsNever<T> extends true ? false
  : [T] extends [Literal] ? [Literal] extends [T] ? true : false : false;
type Every<T> = false extends T ? false : true;
type Get<T, K> = K extends keyof T ? T[K] : never;

/** A rejected argument prints its verdict. */
export type Report<Verdict extends "relkit:ok"> = Verdict;
type Verdict<Ok> = Ok extends true ? "relkit:ok" : "relkit:rejected";
type MethodsOf<T> = IsAny<T> extends true ? never : T extends object ? Keys<T> & Methods : never;

/** Rejected when the module exports no method. */
export type HasMethod<M> = IsAny<M> extends true ? "relkit:ok"
  : IsNever<(keyof M & Methods) | ("default" extends keyof M ? MethodsOf<M["default"]> : never) | ("routes" extends keyof M ? MethodsOf<M["routes"]> : never)> extends true
    ? "relkit:rejected" : "relkit:ok";
/** Rejected when the module exports a value of that name. */
export type NoValue<M, Name> = IsAny<M> extends true ? "relkit:ok" : Verdict<Name extends keyof M ? false : true>;

type RouteMember<T, Raw> = IsAny<T> extends true ? false : unknown extends T ? false
  : "kind" extends Keys<T>
    ? Is<Get<T, "kind">, "route"> extends true
      ? Raw extends true
        ? "raw" extends Keys<T> ? "handler" extends Keys<T> ? true : false : false
        : "target" extends Keys<T> ? true : "handler" extends Keys<T> ? true : false
      : false
    : false;
type IsRoute<T, Raw> = IsNever<T> extends true ? false : IsAny<T> extends true ? false
  : Every<T extends unknown ? RouteMember<T, Raw> : never>;
type Accepts<T, Contract, Name> = IsNever<Contract> extends true ? true
  : Name extends keyof Contract ? [T] extends [Contract[Name]] ? true : false : true;
type Both<A, B> = A extends true ? B : false;
/** Rejected when a named method is not a route, or not what the module contract expects. */
export type RouteExport<M, Name, Contract> = IsAny<M> extends true ? "relkit:ok"
  : Name extends keyof M
    ? Verdict<Both<IsRoute<M[Name], Name extends "ALL" ? true : false>, Accepts<M[Name], Contract, Name>>>
    : "relkit:ok";
/** Rejected when a method of the default export's map is not a route. */
export type RouteMapEntry<M, Name, C extends string = "default"> = IsAny<M> extends true ? "relkit:ok"
  : Name extends MethodsOf<Get<M, C>>
    ? Verdict<IsRoute<Get<Get<M, C>, Name>, Name extends "ALL" ? true : false>> : "relkit:ok";

type Property<T, K> = K extends Keys<NonNullable<T>> ? NonNullable<Get<NonNullable<T>, K>> : undefined;
type HasProperty<T, K> = K extends Keys<NonNullable<T>> ? true : false;
type InputOf<Target> = HasProperty<Target, "input"> extends true
  ? HasProperty<Property<Target, "input">, "~standard"> extends true
    ? HasProperty<Property<Property<Target, "input">, "~standard">, "types"> extends true
      ? HasProperty<Property<Property<Property<Target, "input">, "~standard">, "types">, "input"> extends true
        ? { readonly input: Property<Property<Property<Property<Target, "input">, "~standard">, "types">, "input"> }
        : undefined
      : undefined
    : undefined
  : undefined;
type Declares<Route, Parameter> = IsAny<Route> extends true ? true : HasProperty<Route, "target"> extends true
  ? HasProperty<Route, "request"> extends true
    ? IsNever<Property<Route, "request">> extends true ? InputHas<InputOf<Property<Route, "target">>, Parameter> : true
    : InputHas<InputOf<Property<Route, "target">>, Parameter>
  : true;
type InputHas<Input, Parameter> = Input extends { readonly input: infer Declared }
  ? Parameter extends Keys<Declared> ? true : false : true;
/** Rejected when the target of a named method's inferred path input does not declare it. */
export type PathInput<M, Name, Parameter> = IsAny<M> extends true ? "relkit:ok"
  : Name extends keyof M ? Verdict<Declares<M[Name], Parameter>> : "relkit:ok";
/** The same rule for a method of the default export's map. */
export type MapPathInput<M, Name, C extends string, Parameter> = IsAny<M> extends true ? "relkit:ok"
  : Name extends MethodsOf<Get<M, C>>
    ? Verdict<Declares<Get<Get<M, C>, Name>, Parameter>> : "relkit:ok";

type Intersection<U> = (U extends unknown ? (value: U) => void : never) extends (value: infer I) => void ? I : never;
type Last<U> = Intersection<U extends unknown ? () => U : never> extends () => infer L ? L : never;
type List<U, T extends string[] = []> = IsNever<U> extends true ? T : T["length"] extends ${NAME_SLOTS} ? T
  : Last<U> extends infer L extends string ? List<Exclude<U, L>, [...T, L]> : T;
type Slot<T extends string[], Index extends number> = T[Index] extends string
  ? \`relkit:detail:\${T[Index]}\` : "relkit:ok";
/** The unsupported names of a star export, one per index. */
export type StarName<M, Known, Index extends number> = IsAny<M> extends true ? "relkit:ok"
  : Slot<List<Exclude<Extract<keyof M, string>, Methods | Known>>, Index>;
/** The unsupported names of the default export's map, one per index. */
export type MapName<M, Index extends number, C extends string = "default"> = IsAny<M> extends true ? "relkit:ok"
  : IsAny<Get<M, C>> extends true ? "relkit:ok"
  : Get<M, C> extends object
    ? Slot<List<Exclude<Extract<Keys<Get<M, C>>, string>, Methods>>, Index> : "relkit:ok";

type EventOnly<T> = "invocationMode" extends Keys<T> ? Is<Get<T, "invocationMode">, "event-only"> : false;
type Single<T> = IsAny<T> extends true ? false : IsNever<T> extends true ? false
  : string extends T ? false : [T] extends [Intersection<T>] ? T extends string ? true : false : false;
type Target<T> = EventOnly<T> extends true
  ? Single<Get<T, "id">> extends true
    ? \`relkit:detail:\${Extract<Get<T, "id">, string>}\` : "relkit:rejected"
  : 0;
/** Rejects its \`0\` when the value is an event-only function, printing its id. */
export declare function __relkitTarget<T>(value: T, verdict: Target<T>): T;

type Effects<T> = Get<Get<T, "~effect/Effect">, "_A"> extends (...args: never) => infer Output
  ? VoidOrError<Output> : false;
type ResultMember<T> = [T] extends [void | undefined] ? true
  : "~effect/Effect" extends Keys<T> ? Effects<T>
  : "message" extends Keys<T> ? "name" extends Keys<T> ? true : Failure<T> : Failure<T>;
type Failure<T> = "_tag" extends Keys<T> ? Is<Get<T, "_tag">, "FunctionFailure"> : false;
type VoidOrError<T> = IsAny<T> extends true ? true : unknown extends T ? true : IsNever<T> extends true ? true
  : IsNever<Awaited<T>> extends true ? true : Settled<Awaited<T>>;
type Settled<T> = IsAny<T> extends true ? true : unknown extends T ? true
  : Every<T extends unknown ? ResultMember<T> : never>;
type Absorbs<T> = IsAny<T> extends true ? true : unknown extends T ? true : false;
type Returned<T> = Absorbs<Awaited<T>> extends true ? "relkit:absorbed"
  : VoidOrError<T> extends true ? 0 : "relkit:rejected";
type Handler<F> = IsAny<F> extends true ? 0 : F extends (...args: never) => infer Output ? Returned<Output> : 0;
/** Rejects its \`0\` when the handler succeeds with a value. */
export declare function __relkitHandler<F>(handler: F, verdict: Handler<F>): F;
/** Rejects its \`0\` when the returned value is not void or an error. */
export declare function __relkitReturn<T>(value: T, verdict: Returned<T>): T;
`;
