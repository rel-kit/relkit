import type { ConnectionName, DescriptorBase, DescriptorMetadata } from "../contracts/index.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/index.js";

declare global {
  namespace Relkit {
    /** Generated: one key per file directly in `src/templates/emails/`, without `.tsx`.
     * @experimental Emails are Labs and can change in any release. */
    interface EmailTemplates {}
    /** Generated: the type of each email's descriptor, by its id.
     * @experimental Emails are Labs and can change in any release. */
    interface Emails {}
  }
}

/** Text, or a function of the email's validated input that returns it.
 * @example const subject: EmailText<{ orderId: string }> = ({ orderId }) => `Order ${orderId}`;
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailText<Props> = string | ((input: Props) => string);

/** A template name of the application: a file directly in `src/templates/emails/`, without
 * `.tsx`. Any string when the generated registry names no template.
 * @example const template: EmailTemplateName = "order-receipt";
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailTemplateName = [keyof Relkit.EmailTemplates] extends [never]
  ? string
  : Extract<keyof Relkit.EmailTemplates, string>;

/** Immutable email descriptor returned by `defineEmail`. It is data: it holds no template and
 * loads no engine.
 * @example const email: EmailDescriptor<"orders.receipt", typeof input> = defineEmail({ id: "orders.receipt", input, subject: "Receipt" });
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailDescriptor<
  Id extends string = string,
  Input extends StandardSchemaV1 = StandardSchemaV1,
  Connection extends string = string,
> extends DescriptorBase<"email", Id> {
  /** The input schema. */
  readonly input: Input;
  /** The subject, as text or a function of the input. */
  readonly subject: EmailText<InferOutput<Input>>;
  /** The sender, as text or a function of the input. */
  readonly from?: EmailText<InferOutput<Input>>;
  /** The reply address, as text or a function of the input. */
  readonly replyTo?: EmailText<InferOutput<Input>>;
  /** Named example inputs, in declared order. */
  readonly examples?: Readonly<Record<string, InferInput<Input>>>;
  /** The example names in declared order, which the graph keeps. */
  readonly exampleOrder?: readonly string[];
  /** The template name, when it differs from the descriptor's file name. */
  readonly template?: string;
  /** The `providers` entry the email names with `connection`. */
  readonly profile?: Connection;
}

/** Any email descriptor when its id and input are not known.
 * @example const email: EmailDescriptorAny = orderReceipt;
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailDescriptorAny = EmailDescriptor<string, StandardSchemaV1>;

/** Options of `defineEmail`.
 * @example const options: DefineEmailOptions<"orders.receipt", typeof input> = { id: "orders.receipt", input, subject: "Receipt" };
 * @experimental Emails are Labs and can change in any release.
 */
export interface DefineEmailOptions<
  Id extends string,
  Input extends StandardSchemaV1,
  Connection extends ConnectionName<"email"> = ConnectionName<"email">,
> extends DescriptorMetadata {
  /** Stable, unique id of the email, such as `orders.receipt`; a template types its props by it. */
  readonly id?: Id;
  /** A Standard Schema. It types the subject, the template's props, `send` and `render`. */
  readonly input: Input;
  /** The subject, as text or a function of the input. */
  readonly subject: EmailText<InferOutput<Input>>;
  /** The sender. When left out: the adapter's `from`, then the variable `EMAIL_FROM`. */
  readonly from?: EmailText<InferOutput<Input>>;
  /** The reply address, as text or a function of the input. */
  readonly replyTo?: EmailText<InferOutput<Input>>;
  /** Named example inputs for the Inspector and `relkit check`; the first loads by default. */
  readonly examples?: Readonly<Record<string, InferInput<Input>>>;
  /** The `providers` entry that sends this email: the one named, else `default` when it serves
   * email, else the only email entry. */
  readonly connection?: Connection;
  /** The template in `src/templates/emails/`, without `.tsx`. Set it only when it differs from
   * the descriptor's file name. */
  readonly template?: EmailTemplateName;
}
