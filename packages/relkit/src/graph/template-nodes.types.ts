import type { JsonValue } from "../contracts/index.js";
import type { GraphNodeBase } from "./model.js";

/**
 * One named example input of an email or a PDF, in the order the descriptor declares it.
 * @experimental Emails and PDFs are Labs and can change in any release.
 * @example const example: TemplateExample = { name: "paid", input: { orderId: "ord_1" } };
 */
export interface TemplateExample {
  readonly name: string;
  readonly input: JsonValue;
}

/**
 * An email the application declares with `defineEmail`: its input schema, examples and the
 * template file it renders with.
 * @experimental Emails are Labs and can change in any release.
 * @example const inspect = (value: EmailNode): void => { console.log(value); };
 */
export interface EmailNode extends GraphNodeBase<"email"> {
  readonly input: JsonValue;
  /** Named example inputs, in declared order. */
  readonly examples?: readonly TemplateExample[];
  /** Project-relative path of the template, `src/templates/emails/<name>.tsx`. */
  readonly template: string;
  /** The entry of `providers` it names with `connection`, if any. */
  readonly profile?: string;
}

/**
 * A PDF the application declares with `definePdf`: its input schema, examples, page size and the
 * template file it renders with.
 * @experimental PDFs are Labs and can change in any release.
 * @example const inspect = (value: PdfNode): void => { console.log(value); };
 */
export interface PdfNode extends GraphNodeBase<"pdf"> {
  readonly input: JsonValue;
  /** Named example inputs, in declared order. */
  readonly examples?: readonly TemplateExample[];
  /** Project-relative path of the template, `src/templates/pdfs/<name>.tsx`. */
  readonly template: string;
  readonly size: string;
}
