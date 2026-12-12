/**
 * Renders the descriptor and the template of a scaffolded email or PDF. The descriptor has an input
 * schema and one example, so the Inspector can preview it; the template types its props by the
 * descriptor's id and imports nothing from a service.
 */

import type { DomainArtifact } from "./domain-planning.js";

/**
 * Renders an email descriptor.
 * @param artifact - Its id, binding and path.
 * @param template - The template name to set, when it differs from the file name.
 * @returns The source of `emails/<name>.email.ts`.
 */
export function emailDescriptorSource(artifact: DomainArtifact, template?: string): string {
  return `import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";

const ${artifact.binding} = defineEmail({
  id: "${artifact.id}",
  input: s.object({ name: s.string(), url: s.string() }),
  subject: ({ name }) => \`Hello, \${name}\`,
  // Named inputs for the Inspector and for \`relkit check\`; the first one loads by default.
  examples: {
    first: { name: "Ada", url: "https://example.com" },
  },${templateLine(template)}
});

export default ${artifact.binding};
`;
}

/**
 * Renders a PDF descriptor.
 * @param artifact - Its id, binding and path.
 * @param template - The template name to set, when it differs from the file name.
 * @returns The source of `pdfs/<name>.pdf.ts`.
 * @remarks The field is `text`, not `body`: the Inspector redacts content-named keys such as
 * `body` from graph responses, which would drop the field from the preview form.
 */
export function pdfDescriptorSource(artifact: DomainArtifact, template?: string): string {
  return `import { definePdf } from "relkit/pdfs";
import { s } from "relkit/schema";

const ${artifact.binding} = definePdf({
  id: "${artifact.id}",
  input: s.object({ title: s.string(), text: s.string() }),
  size: "a4",
  filename: ({ title }) => \`\${title.toLowerCase().replaceAll(" ", "-")}.pdf\`,
  // Named inputs for the Inspector and for \`relkit check\`; the first one loads by default.
  examples: {
    first: { title: "Hello", text: "The first page." },
  },${templateLine(template)}
});

export default ${artifact.binding};
`;
}

/**
 * Renders an email template.
 * @param artifact - The descriptor its props come from.
 * @returns The source of `src/templates/emails/<name>.tsx`.
 */
export function emailTemplateSource(artifact: DomainArtifact): string {
  return `import { Body, Button, Container, Heading, Html, Text, type TemplateProps } from "relkit/emails";

export default function ${component(artifact)}(props: TemplateProps<"${artifact.id}">) {
  return (
    <Html lang="en">
      <Body>
        <Container>
          <Heading>Hello, {props.name}</Heading>
          <Text>This email was scaffolded by RelKit. Edit it in this file.</Text>
          <Button href={props.url}>Open</Button>
        </Container>
      </Body>
    </Html>
  );
}
`;
}

/**
 * Renders a PDF template with a footer that numbers the pages.
 * @param artifact - The descriptor its props come from.
 * @returns The source of `src/templates/pdfs/<name>.tsx`.
 */
export function pdfTemplateSource(artifact: DomainArtifact): string {
  return `import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";

export default function ${component(artifact)}(props: TemplateProps<"${artifact.id}">) {
  return (
    <main tw="p-10 text-zinc-900">
      <h1 tw="text-2xl font-semibold">{props.title}</h1>
      <p tw="mt-4">{props.text}</p>
    </main>
  );
}

// Optional: repeats on every page with the same props.
export function Footer() {
  return (
    <div tw="flex w-full justify-center text-[10px] text-gray-500">
      Page <PageNumber /> of <TotalPages />
    </div>
  );
}
`;
}

/**
 * Renders the `template` line of a descriptor.
 * @param template - The template name, or undefined when the file name is the template name.
 * @returns The line, or nothing.
 */
function templateLine(template: string | undefined): string {
  return template === undefined ? "" : `\n  template: ${JSON.stringify(template)},`;
}

/**
 * Names the template component after the descriptor's binding.
 * @param artifact - The descriptor.
 * @returns A PascalCase name.
 */
function component(artifact: DomainArtifact): string {
  return `${artifact.binding.charAt(0).toUpperCase()}${artifact.binding.slice(1)}`;
}
