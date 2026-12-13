/**
 * Reads the template files of an application from disk: the names of the files directly in
 * `src/templates/emails/` and `src/templates/pdfs/`, and every source file under `src/templates`.
 * A file in a subfolder is a shared piece, not a template, and gets no name. Nothing is imported.
 */
import { readdirSync, type Dirent } from "node:fs";
import { join } from "node:path";
import { TEMPLATE_FOLDERS } from "./normalize-graph-templates.js";

/** The root of every template and the pieces they share. */
export const TEMPLATES_ROOT = "src/templates";

/**
 * Lists the template names of one kind, sorted.
 * @param projectRoot - Absolute project root.
 * @param kind - `email` or `pdf`.
 * @returns Each `.tsx` file directly in the kind's folder, without `.tsx`.
 */
export function templateNames(projectRoot: string, kind: "email" | "pdf"): readonly string[] {
  return entries(join(projectRoot, TEMPLATE_FOLDERS[kind]))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
    .map((entry) => entry.name.slice(0, -".tsx".length))
    .filter((name) => name !== "" && !name.endsWith(".d"))
    .sort();
}

/**
 * Lists every TypeScript source under `src/templates`, at any depth, sorted.
 * @param projectRoot - Absolute project root.
 * @returns Project-relative paths with portable separators.
 */
export function templateSourceFiles(projectRoot: string): readonly string[] {
  const found: string[] = [];
  const visit = (folder: string): void => {
    for (const entry of entries(join(projectRoot, folder))) {
      const path = `${folder}/${entry.name}`;
      if (entry.isDirectory() && entry.name !== "node_modules") visit(path);
      else if (entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.d\.tsx?$/.test(entry.name))
        found.push(path);
    }
  };
  visit(TEMPLATES_ROOT);
  return found.sort();
}

/**
 * Reads a folder, treating a missing one as empty.
 * @param folder - Absolute folder path.
 * @returns Its entries, or none.
 */
function entries(folder: string): readonly Dirent[] {
  try {
    return readdirSync(folder, { withFileTypes: true });
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") return [];
    if ((cause as NodeJS.ErrnoException).code === "ENOTDIR") return [];
    throw cause;
  }
}

/**
 * Renders the `EmailTemplates` and `PdfTemplates` interfaces of the context registry: one key per
 * template file directly in its folder, sorted.
 * @param projectRoot - Absolute project root.
 * @param always - Whether to render them when no template exists, because a descriptor does.
 * @returns Interface lines, or none for an application without templates or descriptors.
 */
export function templateNameRegistries(projectRoot: string, always: boolean): readonly string[] {
  const email = templateNames(projectRoot, "email");
  const pdf = templateNames(projectRoot, "pdf");
  if (!always && email.length === 0 && pdf.length === 0) return [];
  const keys = (names: readonly string[]) =>
    names.map(
      (name) => `      ${/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)}: true;`,
    );
  return [
    "    interface EmailTemplates {",
    ...keys(email),
    "    }",
    "    interface PdfTemplates {",
    ...keys(pdf),
    "    }",
  ];
}
