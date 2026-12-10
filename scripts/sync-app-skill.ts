/**
 * Keeps the app skill in one place. `.agents/skills/relkit` is the only hand-edited copy: it is
 * the skill the Skills CLI installs, and this script copies it into every template under
 * `templates/default/v1/<template>/.agents/skills/relkit`. `--check` changes nothing and fails
 * when a template copy differs, or when the source breaks the skill's own rules (name, body
 * length, description length, resolvable links).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { packedTemplates } from "./release-templates";

/** The one hand-edited copy of the app skill, relative to the repository root. */
export const APP_SKILL_SOURCE = ".agents/skills/relkit";
/** The skill's published name. */
export const APP_SKILL_NAME = "relkit";
/** The body may have fewer lines than this. */
export const MAX_BODY_LINES = 500;
/** The description may have fewer characters than this. */
export const MAX_DESCRIPTION_LENGTH = 1024;

/**
 * Names where each template keeps its copy.
 * @param template - Template directory name.
 * @returns The copy's path relative to the repository root.
 */
export function templateSkillPath(template: string): string {
  return `templates/default/v1/${template}/${APP_SKILL_SOURCE}`;
}

/** Lists every file under a directory, relative to it, in a stable order. */
function listFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(directory.length + 1))
    .sort();
}

/**
 * Checks the source against the skill's own rules.
 * @param root - Repository root.
 * @returns One message per problem.
 */
export function checkSource(root: string): string[] {
  const entry = join(root, APP_SKILL_SOURCE, "SKILL.md");
  if (!existsSync(entry)) return [`${APP_SKILL_SOURCE}/SKILL.md: missing.`];
  const text = readFileSync(entry, "utf8");
  const problems: string[] = [];
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const name = /^name:\s*(.+)$/m.exec(front?.[1] ?? "")?.[1]?.trim();
  const description = /^description:\s*(.+)$/m.exec(front?.[1] ?? "")?.[1]?.trim() ?? "";
  if (name !== APP_SKILL_NAME)
    problems.push(`${APP_SKILL_SOURCE}/SKILL.md: name must be ${APP_SKILL_NAME}, not ${name}.`);
  if (description === "" || description.length >= MAX_DESCRIPTION_LENGTH)
    problems.push(
      `${APP_SKILL_SOURCE}/SKILL.md: description has ${description.length} characters; use 1 to ${MAX_DESCRIPTION_LENGTH - 1}.`,
    );
  const lines = text.trimEnd().split("\n").length;
  if (lines >= MAX_BODY_LINES)
    problems.push(`${APP_SKILL_SOURCE}/SKILL.md: ${lines} lines; keep it under ${MAX_BODY_LINES}.`);
  for (const file of listFiles(join(root, APP_SKILL_SOURCE)).filter((f) => f.endsWith(".md"))) {
    const path = join(root, APP_SKILL_SOURCE, file);
    for (const [, target] of readFileSync(path, "utf8").matchAll(/\]\(([^)#\s]+\.md)[^)]*\)/g)) {
      if (target && !/^[a-z]+:/i.test(target) && !existsSync(resolve(dirname(path), target)))
        problems.push(`${APP_SKILL_SOURCE}/${file}: link to ${target} does not resolve.`);
    }
  }
  return problems;
}

/**
 * Compares each template copy with the source, byte for byte.
 * @param root - Repository root.
 * @param templates - Template names; tests pass fixtures.
 * @returns One message per missing, extra or differing file.
 */
export function checkCopies(
  root: string,
  templates: readonly string[] = packedTemplates,
): string[] {
  const source = join(root, APP_SKILL_SOURCE);
  const files = listFiles(source);
  const problems: string[] = [];
  for (const template of templates) {
    const copy = join(root, templateSkillPath(template));
    const present = listFiles(copy);
    for (const file of files) {
      const path = `${templateSkillPath(template)}/${file}`;
      if (!present.includes(file)) problems.push(`${path}: missing.`);
      else if (!readFileSync(join(source, file)).equals(readFileSync(join(copy, file))))
        problems.push(`${path}: differs from ${APP_SKILL_SOURCE}/${file}.`);
    }
    for (const file of present.filter((f) => !files.includes(f)))
      problems.push(`${templateSkillPath(template)}/${file}: not in ${APP_SKILL_SOURCE}.`);
  }
  return problems;
}

/**
 * Replaces each template copy with the source.
 * @param root - Repository root.
 * @param templates - Template names; tests pass fixtures.
 */
export function syncCopies(root: string, templates: readonly string[] = packedTemplates): void {
  const source = join(root, APP_SKILL_SOURCE);
  for (const template of templates) {
    const copy = join(root, templateSkillPath(template));
    rmSync(copy, { recursive: true, force: true });
    for (const file of listFiles(source)) {
      mkdirSync(dirname(join(copy, file)), { recursive: true });
      writeFileSync(join(copy, file), readFileSync(join(source, file)));
    }
  }
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  if (process.argv.includes("--check")) {
    const problems = [...checkSource(root), ...checkCopies(root)];
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) {
      console.error(
        `App skill check failed with ${problems.length} problem(s). Edit ${APP_SKILL_SOURCE}, then run bun scripts/sync-app-skill.ts.`,
      );
      process.exitCode = 1;
    } else console.log(`App skill check passed (${packedTemplates.length} template copies).`);
  } else {
    const problems = checkSource(root);
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) process.exitCode = 1;
    else {
      syncCopies(root);
      console.log(`Copied ${APP_SKILL_SOURCE} into ${packedTemplates.length} templates.`);
    }
  }
}
