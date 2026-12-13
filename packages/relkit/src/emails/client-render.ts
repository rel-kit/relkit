/**
 * Renders an email: validates the input against its schema, loads the template through the
 * manifest's loader, renders HTML with the engine's async `render`, derives the text part with
 * `toPlainText` and resolves the subject. It sends and stores nothing.
 */
import { SchemaValidationError, validate } from "../schema/index.js";
import type { EmailDescriptorAny, EmailText } from "./define-email.types.js";
import type { EmailTemplateLoader, RenderedEmail } from "./client.types.js";
import { loadEmailEngine } from "./engine.js";

/**
 * Validates an input against the email's schema.
 * @param descriptor - The email.
 * @param input - The input a caller passed.
 * @returns The validated value.
 * @throws SchemaValidationError with the issues; nothing has rendered.
 */
export async function validateEmailInput(
  descriptor: EmailDescriptorAny,
  input: unknown,
): Promise<unknown> {
  const result = await validate(descriptor.input, input as never);
  if (result.issues !== undefined) throw new SchemaValidationError(result.issues);
  return result.value;
}

/**
 * Resolves a subject, sender or reply address that is text or a function of the input.
 * @param value - The descriptor's value.
 * @param input - The validated input.
 * @returns The text, or undefined when the descriptor has none.
 */
export function resolveEmailText(
  value: EmailText<unknown> | undefined,
  input: unknown,
): string | undefined {
  return typeof value === "function" ? value(input) : value;
}

/**
 * Renders a validated input with the email's template.
 * @param descriptor - The email.
 * @param value - The validated input.
 * @param loadTemplate - The template's loader.
 * @returns The subject, the HTML and the text.
 */
export async function renderValidated(
  descriptor: EmailDescriptorAny,
  value: unknown,
  loadTemplate: EmailTemplateLoader,
): Promise<RenderedEmail> {
  const [engine, module] = await Promise.all([loadEmailEngine(), loadTemplate()]);
  const component = module.default;
  if (typeof component !== "function" && (typeof component !== "object" || component === null))
    throw new TypeError(
      `The template of email ${descriptor.id} has no component as its default export.`,
    );
  const html = await engine.render(engine.createElement(component, value));
  return Object.freeze({
    subject: resolveEmailText(descriptor.subject, value) ?? "",
    html,
    text: engine.toPlainText(html),
  });
}

/**
 * Validates and renders one input.
 * @param descriptor - The email.
 * @param input - The input a caller passed.
 * @param loadTemplate - The template's loader.
 * @returns The subject, the HTML and the text.
 * @throws SchemaValidationError before anything renders when the input fails the schema.
 * @experimental Emails are Labs and can change in any release.
 */
export async function renderEmail(
  descriptor: EmailDescriptorAny,
  input: unknown,
  loadTemplate: EmailTemplateLoader,
): Promise<RenderedEmail> {
  return renderValidated(descriptor, await validateEmailInput(descriptor, input), loadTemplate);
}
