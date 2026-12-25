/** The shape of one row of `apiPackageDefinitions` in `documentation-catalog.ts`. */

/**
 * Describes a package or a merged area of the API reference and keeps its literal types.
 * @param slug - Folder of its pages.
 * @param title - Name in the navigation.
 * @param packageName - Import path readers use.
 * @param directory - Workspace package or a merged area's folder.
 * @param group - The part of the reference it is in.
 * @returns The row.
 */
export function apiPackage<
  const Slug extends string,
  const Title extends string,
  const PackageName extends string,
  const Directory extends string,
  const Group extends "core" | "integrations",
>(slug: Slug, title: Title, packageName: PackageName, directory: Directory, group: Group) {
  return { slug, title, packageName, directory, group } as const;
}
