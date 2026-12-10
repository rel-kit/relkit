/**
 * Checks authored pages against the component rules in `page-templates/components.md`.
 * A rule at level `error` fails the check. A rule at level `report` or `warning` prints its
 * findings and a count and does not fail: `lib/component-rules.ts` sets each rule's level.
 */
import { resolve } from "node:path";
import { componentFindings, componentRuleLevels } from "../lib/component-rules.js";
import type { ComponentRule } from "../lib/component-rules.js";
import { authoredPages } from "./check-inventory.js";
import { pageSource } from "./component-usage.js";

/**
 * Lists every finding in the authored pages.
 * @param app - Docs app directory.
 * @returns One line per finding as `path:line [rule] message`, keyed by rule.
 */
export async function componentProblems(app: string): Promise<Record<ComponentRule, string[]>> {
  const problems: Record<ComponentRule, string[]> = {
    "hidden-required": [],
    "tabs-alternatives": [],
    "option-table": [],
  };
  for (const path of [...(await authoredPages(app)).keys()].sort())
    for (const finding of componentFindings(pageSource(app, path)))
      problems[finding.rule].push(`${path}:${finding.line} [${finding.rule}] ${finding.message}`);
  return problems;
}

if (import.meta.main) {
  const problems = await componentProblems(resolve(import.meta.dir, ".."));
  let failed = 0;
  for (const [rule, lines] of Object.entries(problems) as [ComponentRule, string[]][]) {
    const level = componentRuleLevels[rule];
    if (lines.length === 0) continue;
    const print = level === "error" ? console.error : console.warn;
    for (const line of lines) print(`${level}: ${line}`);
    if (level === "error") failed += lines.length;
  }
  const count = (rule: ComponentRule) =>
    `${rule} ${problems[rule].length} (${componentRuleLevels[rule]})`;
  console.log(
    `Component rules: ${(Object.keys(problems) as ComponentRule[]).map(count).join(", ")}.`,
  );
  if (failed > 0) process.exit(1);
}
