/**
 * Packages a release marks deprecated on npm right after it publishes them, with the message
 * the package manager shows on install. The message names the replacement package and the
 * migration guide. The publish script runs `npm deprecate` for each one in the batch.
 */

/** Deprecation message per package name. */
export const releaseDeprecations: Readonly<Record<string, string>> = {};

/**
 * Lists the `npm deprecate` invocations for one published batch.
 * @param packages - Published names and versions.
 * @param deprecations - Deprecation message per package name.
 * @returns One argument list per deprecated package in the batch.
 */
export function deprecationCommands(
  packages: readonly { readonly name: string; readonly version: string }[],
  deprecations: Readonly<Record<string, string>> = releaseDeprecations,
): string[][] {
  return packages.flatMap(({ name, version }) => {
    const message = deprecations[name];
    return message === undefined ? [] : [["deprecate", `${name}@${version}`, message]];
  });
}
