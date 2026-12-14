/**
 * Installs the plugin's name hooks on its proxy (design D19): rename of a name, the reference edits
 * of a descriptor file rename, and the deprecation warnings and stale-registry note among the
 * suggestion diagnostics. Each hook falls back to the host's own answer where RelKit has nothing
 * to add or its part throws, and none of them adds an error: every error stays the compiler's own.
 */
import type ts from "./typescript-parser.js";
import { deprecationDiagnostics } from "./editor-deprecations.js";
import { HOST, perProgram, projectSources, relkitOrHost } from "./editor-project.js";
import { staleRegistryNotes } from "./editor-registry-note.js";
import { fileRenameEdits, mergeFileEdits, renameLocations } from "./editor-rename.js";
import { renameSiteAt } from "./editor-rename-sites.js";
import { kindOfFile } from "./rename/rename-target.js";
import type { EditorHookContext, RenameSite } from "./editor.types.js";

/** A rename's site and plan, or undefined where the host renames. */
type Planned =
  { readonly site: RenameSite; readonly outcome: ReturnType<typeof renameLocations> } | undefined;

/**
 * Overrides rename, file rename and suggestion diagnostics on the proxy.
 * @param context - The editor's TypeScript, the host, the proxy, the project and the log.
 */
export function addNameHooks(context: EditorHookContext): void {
  const plans = new WeakMap<ts.Program, Map<string, Planned>>();
  /** The site and plan at a position, planned once per program: both rename hooks read it. */
  const planned = (file: string, position: number): Planned => {
    const program = context.service.getProgram();
    if (program === undefined) return undefined;
    const known = perProgram(plans, program, () => new Map<string, Planned>());
    const key = `${file}\0${position}`;
    if (known.has(key)) return known.get(key);
    const { root } = context.project;
    const sources = projectSources(program, root);
    const site = renameSiteAt(context.typescript, program, { sources, root, file, position });
    const plan: Planned =
      site === undefined ? undefined : { site, outcome: renameLocations(site, { sources, root }) };
    known.set(key, plan);
    return plan;
  };
  installRenameInfo(context, planned);
  installRenameLocations(context, planned);
  installFileRename(context);
  installSuggestions(context);
}

/**
 * Starts a rename of a name, or refuses it with the command that does it.
 * @param context - The hook context.
 * @param planned - The site and plan at a position.
 */
function installRenameInfo(
  { typescript, service, proxy, log }: EditorHookContext,
  planned: (file: string, position: number) => Planned,
): void {
  proxy.getRenameInfo = ((file: string, position: number, ...rest: never[]) =>
    relkitOrHost<ts.RenameInfo>(
      log,
      "getRenameInfo",
      () => {
        const found = planned(file, position);
        if (found === undefined || found.outcome === HOST) return HOST;
        const { site, outcome } = found;
        if ("message" in outcome)
          return { canRename: false, localizedErrorMessage: outcome.message };
        return {
          canRename: true,
          displayName: site.name,
          fullDisplayName: site.name,
          kind: typescript.ScriptElementKind.constElement,
          kindModifiers: "",
          triggerSpan: site.triggerSpan,
        };
      },
      () => service.getRenameInfo(file, position, ...rest),
    )) as ts.LanguageService["getRenameInfo"];
}

/**
 * Every place the typed word goes: the `id`, the export and each reference.
 * @param context - The hook context.
 * @param planned - The site and plan at a position.
 */
function installRenameLocations(
  { service, proxy, log }: EditorHookContext,
  planned: (file: string, position: number) => Planned,
): void {
  proxy.findRenameLocations = ((
    file: string,
    position: number,
    findInStrings: boolean,
    findInComments: boolean,
    preferences: ts.UserPreferences,
  ) =>
    relkitOrHost<readonly ts.RenameLocation[] | undefined>(
      log,
      "findRenameLocations",
      () => {
        const found = planned(file, position);
        if (found === undefined || found.outcome === HOST) return HOST;
        return "message" in found.outcome ? undefined : found.outcome;
      },
      () => service.findRenameLocations(file, position, findInStrings, findInComments, preferences),
    )) as ts.LanguageService["findRenameLocations"];
}

/**
 * Adds the references of a descriptor whose file name is its word to the host's path edits.
 * @param context - The hook context.
 */
function installFileRename({ service, proxy, project, log }: EditorHookContext): void {
  proxy.getEditsForFileRename = (from, to, format, preferences) => {
    const host = service.getEditsForFileRename(from, to, format, preferences);
    return relkitOrHost(
      log,
      "getEditsForFileRename",
      () => {
        const program = service.getProgram();
        // Only a descriptor file's name can be its word; the text decides no more than that here.
        if (program === undefined || kindOfFile(from, "") === undefined) return host;
        const sources = projectSources(program, project.root);
        return mergeFileEdits(
          host,
          fileRenameEdits(program, { sources, root: project.root, from, to }),
        );
      },
      () => host,
    );
  };
}

/**
 * Adds each deprecated form at its place, and the note on an unknown name.
 * @param context - The hook context.
 */
function installSuggestions({ typescript, service, proxy, project, log }: EditorHookContext): void {
  proxy.getSuggestionDiagnostics = (file) => {
    const diagnostics = service.getSuggestionDiagnostics(file);
    return relkitOrHost(
      log,
      "getSuggestionDiagnostics",
      () => {
        const program = service.getProgram();
        const source = program?.getSourceFile(file);
        if (program === undefined || source === undefined) return diagnostics;
        const errors = service.getSemanticDiagnostics(file);
        return [
          ...diagnostics,
          ...deprecationDiagnostics(typescript, program, source, project.root),
          ...staleRegistryNotes(typescript, source, { program, errors, project }),
        ];
      },
      () => diagnostics,
    );
  };
}
