/**
 * Names that one descriptor option uses to refer to another descriptor (design D10): a job's task, a
 * tool's target, an agent's tools, a rate limit's store, an HTTP transform, declared errors and an
 * event function's event. Each name union comes from `Relkit.Names`, so a name of another kind is one
 * error on the string. Before `relkit check` writes the registry, every string is accepted.
 */
import type { InferOutput, StandardSchemaV1 } from "../schema/index.js";

/** The names of one registry, or any string while the registry is empty. */
export type NameIn<R> = [keyof R] extends [never] ? string : keyof R & string;

/** The registered descriptor a name stands for, or `Fallback` when the registry does not have it. */
export type NamedDescriptor<R, N, Fallback> = N extends keyof R
  ? R[N] extends Fallback
    ? R[N]
    : Fallback
  : Fallback;

/** A task's name, for `defineJob({ task })`. */
export type TaskName = NameIn<Relkit.Names.Tasks>;
/** A function's name, for `defineTool({ target })`. */
export type FunctionName = NameIn<Relkit.Names.Functions>;
/** A tool's name, for `defineAgent({ tools })`. */
export type ToolName = NameIn<Relkit.Names.Tools>;
/** A declared error's name, for `errors`. */
export type ErrorName = NameIn<Relkit.Names.Errors>;

/** The caches whose value is a number: the only ones a rate limit can count in. */
type NumericCaches = {
  readonly [
    K in keyof Relkit.Names.Caches as Relkit.Names.Caches[K] extends {
      readonly value: infer Value extends StandardSchemaV1;
    }
      ? InferOutput<Value> extends number
        ? K
        : never
      : never
  ]: Relkit.Names.Caches[K];
};
/** A cache's name whose value is a number, for `rateLimit.store`. */
export type NumericCacheName = [keyof Relkit.Names.Caches] extends [never]
  ? string
  : keyof NumericCaches & string;

/** The stored IDs a registry's descriptors declare, so the earlier spelling keeps compiling. */
type DeclaredIds<R> = {
  readonly [K in keyof R]: R[K] extends { readonly ref: { readonly id: infer Id extends string } }
    ? string extends Id
      ? never
      : Id
    : never;
}[keyof R];

/** A transform's name, or the stored ID it declares, for `http.transform`. */
export type TransformName = NameIn<Relkit.Names.Transforms> | DeclaredIds<Relkit.Names.Transforms>;

/** The transform descriptor a name stands for, for its output type. */
export type TransformOfName<N> = N extends keyof Relkit.Names.Transforms
  ? Relkit.Names.Transforms[N]
  : N extends DeclaredIds<Relkit.Names.Transforms>
    ? {
        [K in keyof Relkit.Names.Transforms]: Relkit.Names.Transforms[K] extends {
          readonly ref: { readonly id: N };
        }
          ? Relkit.Names.Transforms[K]
          : never;
      }[keyof Relkit.Names.Transforms]
    : unknown;

/** An event's name, for `defineEventFunction({ event })`; the stored ID is typed by `EventName`. */
export type EventNameOf = keyof Relkit.Names.Events & string;

/** One declared error: its name, such as `"orders.notFound"`, or the imported error. */
export type DeclaredError = import("./define-error.js").ErrorDescriptorAny | ErrorName;

/** A declared-error list with each name replaced by the error it stands for. */
export type ResolvedErrors<E> = Extract<
  {
    readonly [I in keyof E]: E[I] extends string
      ? NamedDescriptor<Relkit.Names.Errors, E[I], import("./define-error.js").ErrorDescriptorAny>
      : E[I];
  },
  readonly import("./define-error.js").ErrorDescriptorAny[]
>;

/** The error names a declared-error list holds; its imported errors are left out. */
export type ListedErrorNames<E> = E extends readonly unknown[] ? Extract<E[number], string> : never;

/** The data an error name's error is raised with: the input of its schema. */
type ErrorDataOf<N> = Parameters<
  NamedDescriptor<Relkit.Names.Errors, N, import("./define-error.js").ErrorDescriptorAny>["create"]
>[0];

/** The data argument, which may be left out when the schema accepts `undefined`. */
type FailData<D> = undefined extends D ? [data?: D] : [data: D];

/**
 * `context.fail` (design D11), on the context of a handler whose `errors` lists a name. It takes only
 * the listed names and the data of that error's schema, and throws the declared error.
 */
export type FailContext<E> = [ListedErrorNames<E>] extends [never]
  ? {}
  : {
      /**
       * Raises a declared error the definition lists by name. It throws, so write
       * `return context.fail(...)` for the handler's return type to see it.
       * @example return context.fail("orders.notFound", { orderId: input.orderId });
       */
      readonly fail: <const N extends ListedErrorNames<E>>(
        name: N,
        ...data: FailData<ErrorDataOf<N>>
      ) => never;
    };
