/**
 * The hook rules of an exported service (design D7, Labs): a hook a descriptor lists must be declared
 * by `exportService` (`RELKIT_SERVICE_EXPORT_HOOK_UNDECLARED`), a declared hook should be listed
 * somewhere (`…_HOOK_UNUSED`), and one without a default needs a `dev` implementation (`…_DEV_VALUE`).
 */
import type { Diagnostic } from "relkit/diagnostics";
import type ts from "../../typescript-parser.js";
import {
  EXPORT_CODES,
  exportFinding,
  type ExportScope,
  type ExportedServiceScope,
} from "./export-scope.js";
import { declaredHooks, listedEntries } from "./export-service-syntax.js";

/** Hooks listed and not declared, declared and not listed, and required without a `dev` value. */
export function hookFindings(
  service: ExportedServiceScope,
  scope: ExportScope,
): readonly Diagnostic[] {
  const declared = declaredHooks(service, scope);
  const listed = new Set<string>();
  const found: Diagnostic[] = [];
  for (const entry of listedEntries(service, "hooks")) {
    const [owner, word] = entry.name.split(".");
    if (owner !== service.name || word === undefined) continue;
    listed.add(word);
    if (!declared.hooks.has(word))
      found.push(
        exportFinding(
          entry.source,
          entry.node,
          {
            code: EXPORT_CODES.hookUndeclared,
            severity: "error",
            message: `${entry.owner} lists the hook ${entry.name}, which exportService does not declare.`,
            suggestion: `Declare it in hooks/${word}.hook.ts with exportService.hook({ … }) and add it to the hooks of exportService.`,
          },
          scope.projectRoot,
        ),
      );
  }
  return [...found, ...declaredHookFindings(service, scope, declared, listed)];
}

/** Each declared hook must be listed somewhere, and one without a default needs a dev value. */
function declaredHookFindings(
  service: ExportedServiceScope,
  scope: ExportScope,
  declared: ReturnType<typeof declaredHooks>,
  listed: ReadonlySet<string>,
): readonly Diagnostic[] {
  const warn = (node: ts.Node, code: string, message: string, suggestion: string) =>
    exportFinding(
      declared.source,
      node,
      { code, severity: "warning", message, suggestion },
      scope.projectRoot,
    );
  return [...declared.hooks].flatMap(([word, hook]) => [
    ...(listed.has(word)
      ? []
      : [
          warn(
            hook.node,
            EXPORT_CODES.hookUnused,
            `exportService declares the hook ${service.name}.${word}, and no descriptor lists it.`,
            `List it under dependencies: { hooks: ["${service.name}.${word}"] } where it is called, or remove it.`,
          ),
        ]),
    ...(hook.defaulted || declared.dev.has(word)
      ? []
      : [
          warn(
            hook.node,
            EXPORT_CODES.devValue,
            `The hook ${service.name}.${word} has no default and no dev implementation, so the package's own server cannot call it.`,
            `Add dev: { hooks: { ${word}: async (input) => … } } to exportService.`,
          ),
        ]),
  ]);
}
