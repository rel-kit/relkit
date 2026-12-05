/** Finds `@experimental` tags where the maturity table forbids them: in Core packages. */
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { LABS_SOURCES_IN_CORE } from "./maturity-features.js";
import { sourceFiles } from "./maturity.js";
import type { PackageTier } from "./maturity-packages.js";

/** Finds `@experimental` tags in the sources of Core packages, outside their Labs subpaths.
 * @param root - Repository root. @param packages - Core packages to scan.
 * @returns `file:line` locations. */
export function experimentalInCore(root: string, packages: readonly PackageTier[]): string[] {
  return packages.flatMap(({ source }) =>
    sourceFiles(join(root, source))
      .filter((file) => !LABS_SOURCES_IN_CORE.has(relative(root, file)))
      .flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .flatMap((text, index) =>
            /@experimental\b/u.test(text) ? [`${relative(root, file)}:${index + 1}`] : [],
          ),
      ),
  );
}
