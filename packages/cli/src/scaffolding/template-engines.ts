/**
 * The engines `relkit add email`, `relkit add pdf` and `relkit add pdf-block` install, and the
 * pdfcn revision whose blocks were checked against the `takumi-pdf` pin. The pin and the revision
 * are one record: a test fails when relkit's pin moves and the record does not.
 */

import { buildCatalogDependency } from "create-relkit/build-catalog";
import type { DependencySection } from "create-relkit/scaffold-catalog";

/** One package an engine needs, at the version a project without it gets. */
export interface EnginePackage {
  readonly name: string;
  readonly version: string;
  readonly section: DependencySection;
}

/** The `react` versions both engines accept, as relkit's peer range states them. */
export const REACT_RANGE = "^18.0.0 || ^19.0.0";

/**
 * The `takumi-pdf` pin and the pdfcn registry commit whose blocks render on it. They move together:
 * a new pin needs a commit whose every offered block renders at that pin.
 */
export const PDF_BLOCK_SOURCE = Object.freeze({
  takumiPdf: "0.22.2",
  repository: "shadcn-labs/pdfcn",
  commit: "0a169c96667b1dadb9f951f308b6cd9bd0d96e84",
});

/**
 * The npm packages pdfcn items at that commit list, at the versions pdfcn's own site uses. An item
 * that lists `takumi-pdf` gets the pin; `@takumi-rs/helpers` arrives with it; a package missing
 * here stops the command, so a new commit names its packages in this record.
 */
export const PDF_BLOCK_PACKAGES: Readonly<Record<string, readonly EnginePackage[]>> = Object.freeze(
  {
    "takumi-pdf": [],
    "@takumi-rs/helpers": [],
    qrcode: [
      { name: "qrcode", version: "^1.5.4", section: "dependencies" },
      { name: "@types/qrcode", version: "^1.5.6", section: "devDependencies" },
    ],
  },
);

/** React and its types, shared by both engines. */
function reactPackages(): readonly EnginePackage[] {
  return [
    { name: "react", version: buildCatalogDependency("react"), section: "dependencies" },
    {
      name: "@types/react",
      version: buildCatalogDependency("@types/react"),
      section: "devDependencies",
    },
  ];
}

/**
 * Lists the packages an engine needs.
 * @param kind - `email` for React Email, `pdf` for Takumi.
 * @returns The packages, each at the version a project without it gets.
 */
export function enginePackages(kind: "email" | "pdf"): readonly EnginePackage[] {
  if (kind === "pdf")
    return [
      ...reactPackages(),
      { name: "takumi-pdf", version: PDF_BLOCK_SOURCE.takumiPdf, section: "dependencies" },
    ];
  return [
    ...reactPackages(),
    // React Email renders through `react-dom/server`, which it declares as a peer.
    { name: "react-dom", version: buildCatalogDependency("react-dom"), section: "dependencies" },
    { name: "react-email", version: "^6.11.20", section: "dependencies" },
  ];
}

/**
 * Checks a version against a range of caret alternatives such as `^18.0.0 || ^19.0.0`.
 * @param version - A concrete version, such as `19.2.8`.
 * @param range - Caret alternatives joined by `||`.
 * @returns Whether one alternative accepts the version.
 */
export function caretRangeAccepts(version: string, range: string): boolean {
  const actual = parts(version);
  if (actual === undefined) return false;
  return range.split("||").some((alternative) => {
    const floor = parts(alternative.trim().replace(/^\^/, ""));
    if (floor === undefined || floor[0] !== actual[0]) return false;
    for (let index = 1; index < 3; index += 1)
      if (actual[index]! !== floor[index]!) return actual[index]! > floor[index]!;
    return true;
  });
}

/**
 * Reads the lowest version a dependency specification allows, such as `19.2.8` from `^19.2.8`.
 * @param specification - The value in `package.json`.
 * @returns The version, or undefined for a tag, a path or a workspace reference.
 */
export function specificationFloor(specification: string): string | undefined {
  const match = /^[\^~=v]*(\d+\.\d+\.\d+)/.exec(specification.trim());
  return match?.[1];
}

/**
 * Splits a version into its three numbers.
 * @param version - A version, prerelease ignored.
 * @returns The numbers, or undefined when it is not a version.
 */
function parts(version: string): readonly [number, number, number] | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined;
}
