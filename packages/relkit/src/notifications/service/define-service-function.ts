/** `defineFunction` for the functions of the service, whose spans must hold no one's messages. */
import { defineFunction } from "../../functions/define-function.js";
import { keepDefinition } from "../../invocation/kept-definition.js";
import { markUnrecorded } from "../../invocation/unrecorded-functions.js";

/**
 * Defines a function whose input and output no span records. A mount defines each function again,
 * so this keeps itself as the way to do it, and the instance is unrecorded too.
 * @param options - As for `defineFunction`.
 * @returns The function.
 */
export const defineServiceFunction = ((options: Parameters<typeof defineFunction>[0]) => {
  markUnrecorded(options.handler);
  return keepDefinition(defineFunction(options), defineServiceFunction as never, options);
}) as typeof defineFunction;
