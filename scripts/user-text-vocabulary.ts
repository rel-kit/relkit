/**
 * Counts vocabulary violations for `scripts/user-text.ts`: words that `apps/docs/data/vocabulary.json`
 * lists as disallowed synonyms of a preferred term. Violations are warnings; they do not fail the
 * check.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Region } from "./user-text-sources";

/** Repository path of the vocabulary file. */
export const VOCABULARY_PATH = "apps/docs/data/vocabulary.json";

/** One preferred term of the vocabulary. */
export interface VocabularyTerm {
  readonly term: string;
  readonly definition: string;
  readonly evidence: string;
  /** Words that name the same thing and must not replace the term in prose. */
  readonly disallowed: readonly string[];
  /** Phrases in which a disallowed word is correct. */
  readonly exceptions: readonly string[];
  /** Match the disallowed words with their exact letter case. */
  readonly caseSensitive?: boolean;
}

/** One disallowed word found in prose. */
export interface VocabularyFinding {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly term: string;
  readonly text: string;
}

/** A page's path, its source and its prose regions. */
export interface VocabularyPage {
  readonly path: string;
  readonly source: string;
  readonly regions: readonly Region[];
}

/**
 * Reads the vocabulary.
 * @param root - Repository root.
 * @returns The terms, or none when the repository has no vocabulary file.
 */
export function loadVocabulary(root: string): VocabularyTerm[] {
  const file = join(root, VOCABULARY_PATH);
  if (!existsSync(file)) return [];
  return (JSON.parse(readFileSync(file, "utf8")) as { terms: VocabularyTerm[] }).terms;
}

/**
 * Whether the vocabulary applies to a page: authored docs pages and READMEs. Blog posts are dated
 * articles, and contributor guides, skills and the changelog describe the repository in its own terms.
 * @param path - Repository-relative path.
 * @returns Whether to count violations in the page.
 */
export function vocabularyApplies(path: string): boolean {
  if (path.startsWith("apps/docs/content/")) return !path.startsWith("apps/docs/content/blog/");
  return path.endsWith("README.md");
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/**
 * Finds every disallowed word in the prose of the given pages.
 * @param terms - Vocabulary terms.
 * @param pages - Pages with their prose regions.
 * @returns Findings in page order.
 */
export function vocabularyFindings(
  terms: readonly VocabularyTerm[],
  pages: readonly VocabularyPage[],
): VocabularyFinding[] {
  const findings: VocabularyFinding[] = [];
  for (const { term, disallowed, exceptions, caseSensitive } of terms) {
    if (disallowed.length === 0) continue;
    const flags = caseSensitive === true ? "gu" : "giu";
    const words = new RegExp(`\\b(?:${disallowed.map(escape).join("|")})s?\\b`, flags);
    const allowed =
      exceptions.length === 0 ? undefined : new RegExp(exceptions.map(escape).join("|"), "giu");
    for (const { path, source, regions } of pages)
      for (const region of regions) {
        const kept =
          allowed === undefined
            ? []
            : [...region.text.matchAll(allowed)].map(
                (match) => [match.index, match.index + match[0].length] as const,
              );
        for (const match of region.text.matchAll(words)) {
          if (kept.some(([start, end]) => start <= match.index && match.index < end)) continue;
          const before = source.slice(0, region.offset + match.index);
          findings.push({
            file: path,
            line: before.split("\n").length,
            column: before.length - before.lastIndexOf("\n"),
            term,
            text: match[0],
          });
        }
      }
  }
  return findings;
}

/**
 * Counts findings per preferred term.
 * @param terms - Vocabulary terms.
 * @param findings - Findings from `vocabularyFindings`.
 * @returns A count for every term that has a disallowed word, zero included, in vocabulary order.
 */
export function vocabularyCounts(
  terms: readonly VocabularyTerm[],
  findings: readonly VocabularyFinding[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { term, disallowed } of terms) if (disallowed.length > 0) counts[term] = 0;
  for (const finding of findings) counts[finding.term] = (counts[finding.term] ?? 0) + 1;
  return counts;
}

/**
 * Formats the vocabulary report.
 * @param terms - Vocabulary terms.
 * @param findings - Findings from `vocabularyFindings`.
 * @param verbose - Also list every finding with its location.
 * @returns Terminal lines; empty when the vocabulary has no disallowed word.
 */
export function formatVocabulary(
  terms: readonly VocabularyTerm[],
  findings: readonly VocabularyFinding[],
  verbose: boolean,
): string[] {
  const counts = Object.entries(vocabularyCounts(terms, findings));
  if (counts.length === 0) return [];
  const lines = verbose
    ? findings.map(
        ({ file, line, column, term, text }) =>
          `${file}:${line}:${column} [vocabulary] "${text}": write "${term}"`,
      )
    : [];
  lines.push(
    `Vocabulary warnings: ${findings.length} (${counts.map(([term, count]) => `${term} ${count}`).join(", ")}).` +
      (verbose ? "" : " Pass --vocabulary to list them."),
  );
  return lines;
}
