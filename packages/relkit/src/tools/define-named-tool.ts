/**
 * A tool that names its function (design D10): `defineTool({ target: "orders.getOrder", … })`. The
 * function is not imported, so the tool keeps the name under `targetName`, which the compiler reads to
 * resolve the function node an import gives, and reads `target` and builds its invoker once the
 * generated manifest has bound that function. The tool then has the function's schemas, errors and
 * invocation target, exactly as `defineTool` over the imported function gives.
 */
import { createFunctionToolInvoker, type FunctionRefAny } from "../functions/index.js";
import type { FunctionToolRuntimeMetadata } from "../functions/function-tool-runtime.types.js";
import { isDescriptorName, namedDescriptorLookup } from "../invocation/descriptor-names.js";
import { copyFunctionTarget, isFunctionTarget } from "./define-tool-validation.js";

/**
 * Adds the `target` getter and the lazy `invoke` of a tool whose target is a name.
 * @param descriptor - The tool descriptor being built, before it is frozen.
 * @param name - The function's name, such as `orders.getOrder`.
 * @param policy - The tool's ID, side effect, approval, timeout and hooks.
 * @throws TypeError when the target is not a name.
 */
export function defineNamedTarget(
  descriptor: Record<string, unknown>,
  name: string,
  policy: FunctionToolRuntimeMetadata,
): void {
  if (!isDescriptorName(name))
    throw new TypeError(
      `Tool target ${JSON.stringify(name)} is not a name such as "orders.getOrder"`,
    );
  const lookup = namedDescriptorLookup("function", name);
  const fn = (): FunctionRefAny => {
    const found = lookup();
    if (found === undefined || !isFunctionTarget(found))
      throw new TypeError(`Tool target "${name}" names no bound function; run relkit check`);
    return found;
  };
  // Each copy is kept for the descriptor it came from, so a new bind gives a new copy.
  let target: { of: object; value: ReturnType<typeof copyFunctionTarget> } | undefined;
  let invoke: { of: object; value: ReturnType<typeof createFunctionToolInvoker> } | undefined;
  Object.defineProperty(descriptor, "target", {
    enumerable: true,
    // Undefined before the bind, so copying the descriptor reads nothing; see `targetName`.
    get: () => {
      const found = lookup();
      if (found === undefined || !isFunctionTarget(found)) return undefined;
      if (target?.of !== found) target = { of: found, value: copyFunctionTarget(found) };
      return target.value;
    },
  });
  Object.defineProperty(descriptor, "invoke", {
    value: (input: never, options?: Parameters<typeof createFunctionToolInvoker>[1]) => {
      const found = fn();
      if (invoke?.of !== found)
        invoke = { of: found, value: createFunctionToolInvoker(found, policy, descriptor) };
      return invoke.value(input, options as never);
    },
    enumerable: false,
    writable: false,
    configurable: false,
  });
}
