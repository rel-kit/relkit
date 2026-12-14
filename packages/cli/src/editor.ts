/**
 * RelKit's tsserver plugin (design D19): route findings, template names, and names from
 * `Relkit.Names` (definition, rename, file-rename edits, deprecation warnings and the stale-registry
 * note, installed by `editor-hooks.ts`). It wraps the host's language service and adds no error the
 * compiler would not give, so a project type-checks the same without it.
 */
import type ts from "./typescript-parser.js";
import { routeSourceFindings, routeModuleFindings } from "./compiler/editor.js";
import { addNameHooks } from "./editor-hooks.js";
import { HOST, relkitOrHost } from "./editor-project.js";
import { useEditorTypeScript } from "./editor-typescript.js";
import { nameDefinition } from "./editor-names.js";
import { templateDefinition, templateNameFixes, type TemplateFiles } from "./editor-templates.js";
import type { EditorHookContext, EditorLog, EditorModules } from "./editor.types.js";

const ROUTE_DIAGNOSTIC = 99001;

/** Creates the synchronous editor plugin using the editor's own TypeScript instance.
 * @param modules - Editor-provided TypeScript implementation.
 * @returns A plugin factory reading current unsaved source snapshots.
 * @remarks TypeScript's CommonJS plugin loader invokes this synchronously. The host owns
 * language-service disposal; these pure hooks acquire no resources or Effect runtime.
 */
export default function initialize(modules: EditorModules): ts.server.PluginModule {
  const typescript = modules.typescript;
  useEditorTypeScript(typescript);
  return {
    /** Adds RelKit findings and fixes while forwarding all other host methods.
     * @param info - Host language service and plugin context.
     * @returns A synchronous proxy backed by the existing language service.
     */
    create(info) {
      const service = info.languageService;
      const files = templateFiles(typescript, info);
      const context: EditorHookContext = {
        typescript,
        service,
        proxy: forwardingProxy(service),
        project: { root: files.root, modifiedTime: times(typescript, info) },
        log: editorLog(info),
      };
      installRouteDiagnostics(context);
      installDefinition(context, files);
      installTemplateFixes(context, files);
      addNameHooks(context);
      return context.proxy;
    },
  };
}

/**
 * A proxy whose every method forwards to the host's language service.
 * @param service - The host's language service.
 * @returns The proxy, whose methods the installers replace.
 */
function forwardingProxy(service: ts.LanguageService): ts.LanguageService {
  // The host LanguageService contract consists of methods. Fill its own method keys before
  // overriding the hooks, preserving `this` on forwarded calls. Keys stay enumerable so plugins
  // chained after this one can wrap it with spread.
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
  return proxy;
}

/**
 * Writes to tsserver's log, where the host has one.
 * @param info - Host language service and plugin context.
 * @returns A writer; a no-op without a logger.
 */
function editorLog(info: ts.server.PluginCreateInfo): EditorLog {
  // Plugin hosts other than tsserver may leave out the project and its service.
  const project = info.project as ts.server.Project | undefined;
  const logger = project?.projectService?.logger;
  return (message) => logger?.info(message);
}

/**
 * Appends route findings to the host's semantic diagnostics.
 * @param context - The hook context.
 */
function installRouteDiagnostics({ typescript, service, proxy, log }: EditorHookContext): void {
  proxy.getSemanticDiagnostics = (file) => {
    const diagnostics = service.getSemanticDiagnostics(file);
    return relkitOrHost(
      log,
      "getSemanticDiagnostics",
      () => {
        const program = service.getProgram();
        const source = program?.getSourceFile(file);
        if (!program || !source) return diagnostics;
        const findings = [
          ...routeSourceFindings(source, typescript),
          ...routeModuleFindings(program, source, typescript),
        ];
        return [
          ...diagnostics,
          ...findings.map(({ node, message }) => ({
            file: source,
            start: node.getStart(source),
            length: node.getWidth(source),
            category: typescript.DiagnosticCategory.Error,
            code: ROUTE_DIAGNOSTIC,
            source: "relkit",
            messageText: message,
          })),
        ];
      },
      () => diagnostics,
    );
  };
}

/**
 * Follows a template name, a `TemplateProps` id or a name before the host's definitions.
 * @param context - The hook context.
 * @param files - The project's template files.
 */
function installDefinition(
  { typescript, service, proxy, log }: EditorHookContext,
  files: TemplateFiles,
): void {
  proxy.getDefinitionAndBoundSpan = (file, position) =>
    relkitOrHost(
      log,
      "getDefinitionAndBoundSpan",
      () => {
        const program = service.getProgram();
        if (program === undefined) return HOST;
        return (
          templateDefinition(typescript, program, file, position, files) ??
          nameDefinition(typescript, program, file, position) ??
          HOST
        );
      },
      () => service.getDefinitionAndBoundSpan(file, position),
    );
}

/**
 * Adds a fix per registered template to the host's fixes for an unknown name.
 * @param context - The hook context.
 * @param files - The project's template files.
 */
function installTemplateFixes(
  { typescript, service, proxy, log }: EditorHookContext,
  files: TemplateFiles,
): void {
  proxy.getCodeFixesAtPosition = (file, start, end, codes, format, preferences) => {
    const fixes = service.getCodeFixesAtPosition(file, start, end, codes, format, preferences);
    return relkitOrHost(
      log,
      "getCodeFixesAtPosition",
      () => {
        const program = service.getProgram();
        if (program === undefined) return fixes;
        return [...fixes, ...templateNameFixes(typescript, program, file, start, files)];
      },
      () => fixes,
    );
  };
}

/**
 * Reads file modification times through tsserver's host, else the file system.
 * @param typescript - The editor's TypeScript, whose `sys` reads the file system.
 * @param info - Host language service and plugin context.
 * @returns A reader that answers undefined where no time is known.
 */
function times(
  typescript: typeof ts,
  info: ts.server.PluginCreateInfo,
): (path: string) => Date | undefined {
  // Plugin hosts other than tsserver may leave out the server host.
  const host = info.serverHost as ts.server.ServerHost | undefined;
  const read = host?.getModifiedTime?.bind(host) ?? typescript.sys.getModifiedTime;
  return (path) => read?.(path);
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
