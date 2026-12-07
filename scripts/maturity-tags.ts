/** Finds `@experimental` tags where the maturity table forbids them: in Core packages. */
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { labsSourcesInCore, type MaturityFeature } from "./maturity-features.js";
import { sourceFiles } from "./maturity.js";
import type { PackageTier } from "./maturity-packages.js";

/** Finds `@experimental` tags in the sources of Core packages, outside the Labs sources of the
 * table's Labs features.
 * @param root - Repository root. @param packages - Core packages to scan.
 * @param features - The maturity table.
 * @returns `file:line` locations. */
export function experimentalInCore(
  root: string,
  packages: readonly PackageTier[],
  features?: readonly Pick<MaturityFeature, "name" | "tier">[],
): string[] {
  const labs = labsSourcesInCore(features);
  return packages.flatMap(({ source }) =>
    sourceFiles(join(root, source))
      .filter((file) => !labs.has(relative(root, file)))
      .flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .flatMap((text, index) =>
            /@experimental\b/u.test(text) ? [`${relative(root, file)}:${index + 1}`] : [],
          ),
      ),
  );
}
