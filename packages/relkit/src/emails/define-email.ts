/**
 * Defines an email: data that names its input, subject, sender and template, and loads no
 * template or engine. The compiler finds the template by the descriptor's file name.
 */
import { createUnboundIdentity } from "../invocation/index.js";
import {
  createDescriptorBase,
  deepFreeze,
  normalizeId,
  type ConnectionName,
} from "../contracts/index.js";
import {
  assertExamples,
  assertTemplateName,
  assertTemplateOptions,
  assertTextOrFunction,
} from "../contracts/template-descriptor.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import type { DefineEmailOptions, EmailDescriptor } from "./define-email.types.js";
import { keepDefinition } from "../invocation/kept-definition.js";

const OPTIONS: ReadonlySet<string> = new Set([
  "id",
  "input",
  "subject",
  "from",
  "replyTo",
  "examples",
  "connection",
  "template",
  "title",
  "description",
  "tags",
]);

/** Defines an email. Put it in `emails/<name>.email.ts` and its template in
 * `src/templates/emails/<name>.tsx`; set `template` only when the names differ.
 * @param options - The id, the input schema, the subject and the optional sender, reply address,
 * examples, entry and template.
 * @returns An immutable descriptor that handlers declare under `dependencies.emails`.
 * @throws TypeError for an unknown option, an input that is not a Standard Schema, or a malformed
 * field.
 * @example
 * export const orderReceipt = defineEmail({
 *   id: "receipt",
 *   input: z.object({ orderId: z.string() }),
 *   subject: ({ orderId }) => `Your receipt for order ${orderId}`,
 *   examples: { paid: { orderId: "ord_1042" } },
 * });
 * @experimental Emails are Labs and can change in any release.
 */
export function defineEmail<
  const Id extends string,
  const Input extends StandardSchemaV1,
  const Connection extends ConnectionName<"email"> = never,
>(options: DefineEmailOptions<Id, Input, Connection>): EmailDescriptor<Id, Input, Connection> {
  assertTemplateOptions("defineEmail", options, OPTIONS);
  assertTextOrFunction("defineEmail", "subject", options.subject, true);
  assertTextOrFunction("defineEmail", "from", options.from, false);
  assertTextOrFunction("defineEmail", "replyTo", options.replyTo, false);
  assertExamples("defineEmail", options.examples);
  assertTemplateName("defineEmail", options.template);
  const profile = options.connection === undefined ? undefined : normalizeId(options.connection);
  const base = createDescriptorBase(
    "email",
    (options.id ?? createUnboundIdentity()) as Id,
    options,
  );
  return keepDefinition(
    deepFreeze({
      ...base,
      input: options.input,
      subject: options.subject,
      ...(options.from === undefined ? {} : { from: options.from }),
      ...(options.replyTo === undefined ? {} : { replyTo: options.replyTo }),
      ...(options.examples === undefined
        ? {}
        : { examples: { ...options.examples }, exampleOrder: Object.keys(options.examples) }),
      ...(options.template === undefined ? {} : { template: options.template }),
      ...(profile === undefined ? {} : { profile }),
    }),
    defineEmail,
    options,
  ) as unknown as EmailDescriptor<Id, Input, Connection>;
}
