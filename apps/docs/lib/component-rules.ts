/**
 * Lint rules for components in authored pages, from `page-templates/components.md`: required
 * content stays visible, `Tabs` hold alternatives, and an option table is a type-table candidate.
 */
import { candidateCounts, componentTree, flatten, maskCode } from "./component-usage.js";
import type { ComponentElement } from "./component-usage.js";

/** How a rule's findings are treated by `check:components`. */
export const componentRuleLevels = {
  /** A step, warning or prerequisite inside a collapsed or non-default-tab component. */
  "hidden-required": "error",
  /** A `Tabs` group with fewer than two tabs holds no alternatives. */
  "tabs-alternatives": "error",
  /** A pipe table with type and default columns; `TypeTable` fits it. */
  "option-table": "warning",
} as const satisfies Record<string, "error" | "report" | "warning">;

/** One rule name. */
export type ComponentRule = keyof typeof componentRuleLevels;

/** One finding with the line it starts on. */
export interface ComponentFinding {
  readonly rule: ComponentRule;
  readonly line: number;
  readonly message: string;
}

const COLLAPSED = ["Accordion", "AccordionItem", "Expandable"];

function lineOf(source: string, offset: number): number {
  return source.slice(0, offset).split("\n").length;
}

/**
 * Names the required content a region holds.
 * @param source - Page source.
 * @param masked - The same source with code blanked.
 * @param element - Element whose content is hidden until the reader opens it.
 * @returns What was found, such as `a numbered step`; empty when the region holds none.
 */
function requiredContent(source: string, masked: string, element: ComponentElement): string[] {
  const text = masked.slice(element.innerStart, element.innerEnd);
  const nested = flatten(element.children);
  const found: string[] = [];
  if (nested.some(({ name }) => name === "Steps" || name === "Step") || /^#+ \d+\. /mu.test(text))
    found.push("a numbered step");
  const callouts = nested.filter(({ name }) => name === "Callout").map((item) => item.attributes);
  if (
    callouts.some((attributes) => /\btype="(?:warning|danger)"/u.test(attributes)) ||
    /^:::(?:warning|danger|caution|error|warn)\b/mu.test(text)
  )
    found.push("a warning");
  const raw = source.slice(element.innerStart, element.innerEnd);
  if (
    callouts.some((attributes) =>
      /\btitle="(?:Before you begin|Prerequisites?)"/iu.test(attributes),
    ) ||
    /^#+ (?:Before you begin|Prerequisites?|Pre-setup)\b/imu.test(raw)
  )
    found.push("a prerequisite");
  return found;
}

/**
 * Checks one page against the component rules.
 * @param source - Page source, with any partial includes already expanded.
 * @returns Findings in page order.
 */
export function componentFindings(source: string): ComponentFinding[] {
  const masked = maskCode(source);
  const elements = flatten(componentTree(source));
  const findings: ComponentFinding[] = [];
  const hidden = (element: ComponentElement, where: string) => {
    const found = requiredContent(source, masked, element);
    if (found.length > 0)
      findings.push({
        rule: "hidden-required",
        line: lineOf(source, element.start),
        message: `${found.join(" and ")} inside ${where}; required content stays visible.`,
      });
  };
  for (const element of elements) {
    if (COLLAPSED.includes(element.name)) {
      const outer = elements.some(
        (other) =>
          other !== element &&
          COLLAPSED.includes(other.name) &&
          other.start < element.start &&
          element.innerEnd <= other.innerEnd,
      );
      if (!outer) hidden(element, `<${element.name}>`);
    }
    if (element.name !== "Tabs") continue;
    const tabs = element.children.filter(({ name }) => name === "Tab");
    if (tabs.length < 2)
      findings.push({
        rule: "tabs-alternatives",
        line: lineOf(source, element.start),
        message: `<Tabs> with ${tabs.length} tab(s); use Tabs only for two or more alternatives.`,
      });
    const first = Number(/\bdefaultTabIndex=\{(\d+)\}/u.exec(element.attributes)?.[1] ?? 0);
    tabs.forEach((tab, index) => {
      if (index !== first) hidden(tab, "a tab that is not shown first");
    });
  }
  const tables = candidateCounts(source)["type-table"];
  if (tables > 0)
    findings.push({
      rule: "option-table",
      line: 1,
      message: `${tables} option table(s) with type and default columns; use TypeTable.`,
    });
  return findings.sort((left, right) => left.line - right.line);
}
