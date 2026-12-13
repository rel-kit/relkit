import type { InferOutput, StandardSchemaV1 } from "../schema/index.js";

/** The validated input of an email descriptor type. */
type EmailInputOf<Descriptor> = Descriptor extends { readonly input: infer Input }
  ? Input extends StandardSchemaV1
    ? InferOutput<Input>
    : never
  : never;

/** The props of an email template: the input type of the email with that id, read from the
 * generated registry, so a template imports no file of a service. An id no email has is one
 * error, on the id.
 * @example export default function OrderReceipt(props: TemplateProps<"orders.receipt">) {}
 * @experimental Emails are Labs and can change in any release.
 */
export type TemplateProps<Id extends keyof Relkit.Emails> = [Id] extends [keyof Relkit.Emails]
  ? EmailInputOf<Relkit.Emails[Id]>
  : // A wrong id already fails the constraint; `any` keeps that the only error.
    any;

/** The type of a component that accepts the props of the email with that id. The generated
 * `template-checks.ts` asserts each template against it.
 * @example null! as typeof OrderReceipt satisfies TemplateFor<"orders.receipt">;
 * @experimental Emails are Labs and can change in any release.
 */
export type TemplateFor<Id extends keyof Relkit.Emails> = (props: TemplateProps<Id>) => unknown;
