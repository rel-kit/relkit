/** Recomputes the heading anchors the single CLI reference page had, so the index can keep them. */
import { extractHeadings } from "blume/core/sources/normalize.ts";
import type { CliHelpCommand } from "@relkit/cli/help";

/** Anchor key of the root command's own headings. */
export const ROOT_KEY = "";

/** Lists the old page's headings in order: each command, then its examples, then its children. */
function legacyHeadings(
  command: CliHelpCommand,
  depth: number,
  owner: string,
  lines: string[],
  owners: string[],
): void {
  const heading = "#".repeat(Math.min(depth, 6));
  const text = `\`${command.usage}\``;
  lines.push(`${heading} ${text}`);
  owners.push(owner);
  if (command.examples.length) {
    lines.push(`${heading}# Examples`);
    owners.push(owner);
  }
  for (const child of command.commands)
    legacyHeadings(child, depth + 1, owner === ROOT_KEY ? child.name : owner, lines, owners);
}

/** Computes the anchors of the retired one-page reference, grouped by the top-level command that owned them.
 * @param model - Root command of the help model. @returns Anchors per top-level command name; the root's under ROOT_KEY. */
export function legacyAnchors(model: CliHelpCommand): Map<string, string[]> {
  const lines: string[] = [];
  const owners: string[] = [];
  legacyHeadings(model, 2, ROOT_KEY, lines, owners);
  const headings = extractHeadings(lines.join("\n\n"));
  const anchors = new Map<string, string[]>();
  headings.forEach((heading, index) => {
    const owner = owners[index]!;
    anchors.set(owner, [...(anchors.get(owner) ?? []), heading.slug]);
  });
  return anchors;
}
