/** Greets a name with the importer's props and its formatName hook. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const greet = defineFunction({
  input: z.object({ name: z.string().min(1) }),
  output: z.object({ message: z.string() }),
  dependencies: { hooks: ["hello.formatName"] },
  /**
   * Formats the name through the hook and greets it with the props.
   * @param input - Validated name from the function schema.
   * @param context - RelKit invocation context with the props and the hook.
   * @returns Greeting response matching the output schema.
   */
  handler: async ({ name }, context) => {
    const shown = await context.hooks.hello.formatName({ name });
    return { message: `${context.props.greeting}, ${shown}, from ${context.props.appName}!` };
  },
});
