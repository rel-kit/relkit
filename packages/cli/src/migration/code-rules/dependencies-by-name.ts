/**
 * Rule `dependencies-by-name` (design D3): a definition's dependency maps become lists of names, its
 * handler paths gain the service, and what the earlier form gave every handler (the default database,
 * constants and prompts) is declared where the handler reads it. A definition with a read the rule
 * cannot follow keeps its maps, and the finding says where.
 */
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import { applied, applyTextEdits, findingAt, type TextEdit } from "../code-edits.js";
import type { CodeFinding, CodeRule } from "../code-migration.types.js";
import { handlerSites } from "./handler-context.js";
import { planDefinition } from "./dependencies-by-name-plan.js";
import { importRemovals } from "./service-name-lists.js";
import { clientEdits } from "./dependencies-by-name-clients.js";

const RULE = "dependencies-by-name";

export const dependenciesByNameRule: CodeRule = {
  id: RULE,
  summary: "Name each dependency in a list instead of mapping imported descriptors",
  guide: "dependencies-by-name",
  appliesTo: (path) =>
    /^(?:src|tests?)\/.*\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    if (!/\bdependencies\b|\bclients\b|\binvokeFunction\b/.test(file.text))
      return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const maps: ts.Node[] = [];
    const bindings = new Set<string>();
    for (const site of handlerSites(source)) {
      const planned = planDefinition(source, site.definition.options, site.handler, context);
      if (planned === undefined) continue;
      if ("blocked" in planned) {
        findings.push(
          ...planned.blocked.map(({ node, message }) =>
            findingAt(source, node, RULE, `The dependency maps stay. ${message}`),
          ),
        );
        continue;
      }
      edits.push(...planned.edits);
      maps.push(...planned.maps);
      for (const binding of planned.bindings) bindings.add(binding);
      findings.push(
        applied(
          findingAt(
            source,
            site.definition.call,
            RULE,
            `Named the dependencies in lists: ${planned.summary}.`,
          ),
        ),
      );
    }
    if (maps.length > 0) edits.push(...importRemovals(source, bindings, maps));
    const clients = clientEdits(source, context);
    edits.push(...clients.edits);
    findings.push(
      ...clients.findings.map(({ node, message, done }) => {
        const finding = findingAt(source, node, RULE, message);
        return done === true ? applied(finding) : finding;
      }),
    );
    return { text: applyTextEdits(file.text, edits), findings };
  },
};
