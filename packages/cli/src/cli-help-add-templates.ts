import { argument, command, option } from "./cli-help-builders.js";
import type { CliHelpOption } from "./cli-help-types.js";
import { emailProviderValues } from "./scaffolding/email-providers.js";

/**
 * Builds the `--provider` option of `relkit add email` from the table of shipped adapters.
 * @param values - The `--provider` values; tests pass their own table's.
 * @returns The option: a string the command checks, so an unknown value gets the guide.
 */
export function emailProviderOption(values: readonly string[] = emailProviderValues()) {
  return option(
    "provider",
    "string",
    `Add an email entry with this adapter when the application has none: ${values.join(", ")}`,
  );
}

const template = option(
  "template",
  "string",
  "Template name when it differs from the name, such as when the name's template exists",
);
const shareTemplate = option(
  "share-template",
  "boolean",
  "Use the existing template of the name instead of creating one",
);

/**
 * Builds the help of the email, PDF and PDF block commands.
 * @param common - The common add flags.
 * @returns The three command nodes.
 * @experimental Emails and PDFs are Labs and can change in any release.
 */
export function templateCommands(common: readonly CliHelpOption[]) {
  return [
    command(
      "email",
      "Create an email descriptor and its template; the first prepares the project",
      "relkit add email [name]",
      {
        arguments: [argument("name", false, "Email name")],
        options: [...common, emailProviderOption(), template, shareTemplate],
      },
    ),
    command(
      "pdf",
      "Create a PDF descriptor and its template; the first prepares the project",
      "relkit add pdf [name]",
      {
        arguments: [argument("name", false, "PDF name")],
        options: [...common, template, shareTemplate],
      },
    ),
    command(
      "pdf-block",
      "Copy a pdfcn block under src/templates/pdfs/blocks",
      "relkit add pdf-block [name]",
      {
        arguments: [argument("name", false, "Block name, such as invoice-minimal")],
        options: [
          common[0]!,
          option("no-install", "boolean", "Do not install newly required packages"),
          option("overwrite", "boolean", "Replace files of the block that exist"),
        ],
      },
    ),
  ];
}
