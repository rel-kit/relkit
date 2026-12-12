/**
 * The email components of React Email 6, re-exported so a template imports them from
 * `relkit/emails` only. Each one renders the engine's own component, which RelKit loads before a
 * render, so importing this module loads no module of `react` or `react-email`. React Email's
 * `Tailwind` renders function components through, so a layout that wraps its body in `Tailwind`
 * gets the same styles as with the engine's components directly.
 */
import type * as Engine from "react-email";
import { loadedEmailEngine } from "./engine.js";
import { EmailEngineNotLoadedError } from "./runtime-errors.js";

function lazy<Name extends keyof typeof Engine>(name: Name): (typeof Engine)[Name] {
  const component = (props: unknown) => {
    const engine = loadedEmailEngine();
    if (engine === undefined) throw new EmailEngineNotLoadedError(name);
    return engine.createElement(engine.components[name], props);
  };
  Object.defineProperty(component, "name", { value: name });
  return component as unknown as (typeof Engine)[Name];
}

/** The root of an email. @experimental Emails are Labs and can change in any release. */
export const Html: typeof Engine.Html = lazy("Html");
/** The head of an email. @experimental Emails are Labs and can change in any release. */
export const Head: typeof Engine.Head = lazy("Head");
/** The body of an email. @experimental Emails are Labs and can change in any release. */
export const Body: typeof Engine.Body = lazy("Body");
/** A centered column. @experimental Emails are Labs and can change in any release. */
export const Container: typeof Engine.Container = lazy("Container");
/** A full-width block. @experimental Emails are Labs and can change in any release. */
export const Section: typeof Engine.Section = lazy("Section");
/** A table row. @experimental Emails are Labs and can change in any release. */
export const Row: typeof Engine.Row = lazy("Row");
/** A table cell. @experimental Emails are Labs and can change in any release. */
export const Column: typeof Engine.Column = lazy("Column");
/** A heading. @experimental Emails are Labs and can change in any release. */
export const Heading: typeof Engine.Heading = lazy("Heading");
/** A paragraph. @experimental Emails are Labs and can change in any release. */
export const Text: typeof Engine.Text = lazy("Text");
/** A link styled as a button. @experimental Emails are Labs and can change in any release. */
export const Button: typeof Engine.Button = lazy("Button");
/** A link. @experimental Emails are Labs and can change in any release. */
export const Link: typeof Engine.Link = lazy("Link");
/** An image. @experimental Emails are Labs and can change in any release. */
export const Img: typeof Engine.Img = lazy("Img");
/** A horizontal rule. @experimental Emails are Labs and can change in any release. */
export const Hr: typeof Engine.Hr = lazy("Hr");
/** The preview text an inbox shows. @experimental Emails are Labs and can change in any release. */
export const Preview: typeof Engine.Preview = lazy("Preview");
/** A web font. @experimental Emails are Labs and can change in any release. */
export const Font: typeof Engine.Font = lazy("Font");
/** Markdown rendered to email HTML. @experimental Emails are Labs and can change in any release. */
export const Markdown: typeof Engine.Markdown = lazy("Markdown");
/** A block of code. @experimental Emails are Labs and can change in any release. */
export const CodeBlock: typeof Engine.CodeBlock = lazy("CodeBlock");
/** Inline code. @experimental Emails are Labs and can change in any release. */
export const CodeInline: typeof Engine.CodeInline = lazy("CodeInline");
/** Inlines Tailwind classes as styles. @experimental Emails are Labs and can change in any release. */
export const Tailwind: typeof Engine.Tailwind = lazy("Tailwind");
