import type {
  ErrorDescriptorAny,
  FunctionDependencies,
  FunctionHandlerValidation,
} from "../functions/index.js";
import type { EventInputByName, EventName, EventReference } from "./event-registry.js";
import type {
  DeclaredError,
  FailContext,
  ResolvedErrors,
} from "../functions/reference-names.types.js";
import type { DefineEventFunctionOptions, EventFunctionContext } from "./event-function.types.js";
export type { ErrorDescriptorAny, FunctionDependencies } from "../functions/index.js";
export type { EventName } from "./event-registry.js";
export type {
  EventFunctionDescriptor,
  EventFunctionDescriptorAny,
} from "./event-function.types.js";

/** Error declarations inferred from a function definition.
 * @example type Errors = ErrorListOf<typeof options>
 */
export type ErrorListOf<Options> = Options extends {
  readonly errors: infer Errors extends readonly DeclaredError[];
}
  ? ResolvedErrors<Errors>
  : readonly [];

/** Handler-aware options for an event function definition.
 * @example type Options = EventFunctionCallOptions<"receipt.send", "orders.created", [], {}>
 */
export type EventFunctionCallOptions<
  Id extends string,
  Event extends EventReference,
  Dependencies extends FunctionDependencies,
  Errors extends readonly DeclaredError[] = readonly [],
> = Omit<
  DefineEventFunctionOptions<Id, Event, Dependencies, readonly ErrorDescriptorAny[]>,
  "handler" | "errors"
> & {
  /** Declared errors the handler may return: their names, such as `"orders.notFound"`, or the
   * imported errors. */
  readonly errors?: Errors;
  /** Handles one delivery: receives the event's data and `context`, returns nothing. With errors
   * listed by name, `context.fail` raises them. */
  readonly handler: (
    input: EventInputByName<Event>,
    context: EventFunctionContext<Event, Dependencies> & FailContext<Errors>,
  ) => unknown;
};

/** Validates a handler's result against declared errors and void success.
 * @example type Validation = EventFunctionValidation<typeof options>
 */
export type EventFunctionValidation<
  Options extends { readonly handler: (...args: never[]) => unknown },
> = FunctionHandlerValidation<Awaited<ReturnType<Options["handler"]>>, void, ErrorListOf<Options>>;
