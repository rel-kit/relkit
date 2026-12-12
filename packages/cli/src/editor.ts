import type ts from "./typescript-parser.js";
import { routeSourceFindings, routeModuleFindings } from "./compiler/editor.js";
import { templateDefinition, templateNameFixes, type TemplateFiles } from "./editor-templates.js";
import type { EditorModules } from "./editor.types.js";

const ROUTE_DIAGNOSTIC = 99001;

/** Creates the synchronous editor plugin using the editor's own TypeScript instance.
 * @param modules - Editor-provided TypeScript implementation.
 * @returns A plugin factory reading current unsaved source snapshots.
 * @remarks TypeScript's CommonJS plugin loader invokes this synchronously. The host owns
 * language-service disposal; these pure hooks acquire no resources or Effect runtime.
 */
export default function initialize(modules: EditorModules): ts.server.PluginModule {
  const typescript = modules.typescript;
  return {
    /** Adds RelKit findings and fixes while forwarding all other host methods.
     * @param info - Host language service and plugin context.
     * @returns A synchronous proxy backed by the existing language service.
     */
    create(info) {
      const service = info.languageService;
      // The host LanguageService contract consists of methods. Fill its own method
      // keys before overriding the two hooks, preserving `this` on forwarded calls.
      // Keys stay enumerable so plugins chained after this one can wrap it with spread.
      const proxy = Object.create(null) as ts.LanguageService;
      for (const key of Object.keys(service) as (keyof ts.LanguageService)[]) {
        Object.defineProperty(proxy, key, {
          value: (...args: unknown[]) =>
            (service[key] as (...args: unknown[]) => unknown).apply(service, args),
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
      /** Reads current host snapshots and appends route findings.
       * @param file - Source file requested by the editor.
       * @returns Host diagnostics followed by RelKit diagnostics, or just host results
       * when the file or current program is unavailable.
       */
      proxy.getSemanticDiagnostics = (file) => {
        const diagnostics = service.getSemanticDiagnostics(file);
        const program = service.getProgram();
        const source = program?.getSourceFile(file);
        if (!program || !source) return diagnostics;
        return [
          ...diagnostics,
          ...[
            ...routeSourceFindings(source, typescript),
            ...routeModuleFindings(program, source, typescript),
          ].map(({ node, message }) => ({
            file: source,
            start: node.getStart(source),
            length: node.getWidth(source),
            category: typescript.DiagnosticCategory.Error,
            code: ROUTE_DIAGNOSTIC,
            source: "relkit",
            messageText: message,
          })),
        ];
      };
      const files = templateFiles(typescript, info);
      /** Follows a template name or a `TemplateProps` id before the host's own definitions.
       * @param file - Source file requested by the editor.
       * @param position - The caret.
       * @returns The template or descriptor, else the host's definitions.
       */
      proxy.getDefinitionAndBoundSpan = (file, position) => {
        const program = service.getProgram();
        const found =
          program === undefined
            ? undefined
            : templateDefinition(typescript, program, file, position, files);
        return found ?? service.getDefinitionAndBoundSpan(file, position);
      };
      /** Adds a fix per registered template to the host's fixes for an unknown name.
       * @returns The host's fixes followed by the template fixes.
       */
      proxy.getCodeFixesAtPosition = (file, start, end, codes, format, preferences) => {
        const fixes = service.getCodeFixesAtPosition(file, start, end, codes, format, preferences);
        const program = service.getProgram();
        if (program === undefined) return fixes;
        return [...fixes, ...templateNameFixes(typescript, program, file, start, files)];
      };
      return proxy;
    },
  };
}

/** Reads the project's template files through the host, at the project's root.
 * @param typescript - The editor's TypeScript.
 * @param info - Host language service and plugin context.
 * @returns The root and file readers the template hooks use.
 */
function templateFiles(typescript: typeof ts, info: ts.server.PluginCreateInfo): TemplateFiles {
  const host = info.languageServiceHost as ts.LanguageServiceHost | undefined;
  const root = (host?.getCurrentDirectory() ?? typescript.sys.getCurrentDirectory()).replace(
    /\\/g,
    "/",
  );
  const fileExists = (path: string) => (host?.fileExists ?? typescript.sys.fileExists)(path);
  const readDirectory = host?.readDirectory?.bind(host) ?? typescript.sys.readDirectory;
  return {
    root,
    fileExists,
    templateNames: (kind) => {
      const folder = `${root}/src/templates/${kind === "email" ? "emails" : "pdfs"}`;
      return readDirectory(folder, [".tsx"], undefined, undefined, 1)
        .map((path) => path.replace(/\\/g, "/"))
        .filter(
          (path) => path.slice(0, path.lastIndexOf("/")) === folder && !path.endsWith(".d.tsx"),
        )
        .map((path) => path.slice(folder.length + 1, -".tsx".length))
        .sort();
    },
  };
}
