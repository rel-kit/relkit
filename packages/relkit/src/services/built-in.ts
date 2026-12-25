/**
 * Services RelKit ships as exports of its own (design D2, Labs). They are mounted through the import
 * path, so this file says what makes one: its contract names `relkit` as the package. A message about
 * one names the call the developer wrote rather than an import of a package.
 */

const PACKAGE = "relkit";

/**
 * Whether an export is part of RelKit, and no package the application installed.
 * @param packageName - The package its contract names.
 * @returns True for a service RelKit ships.
 * @experimental
 */
export function isBuiltInPackage(packageName: string): boolean {
  return packageName === PACKAGE;
}

/**
 * A mounted service as a message names it after "the".
 * @param service - The application's service name.
 * @param packageName - The package the export comes from.
 * @param detail - What follows the name of a package's import; the package by default.
 * @returns `import payments (@acme/moyasar)`, or `notifications service alerts`.
 * @experimental
 */
export function mountLabel(service: string, packageName: string, detail = packageName): string {
  return isBuiltInPackage(packageName)
    ? `notifications service ${service}`
    : `import ${service} (${detail})`;
}

/**
 * The call that mounts a service, as a fix names it.
 * @param packageName - The package the export comes from.
 * @returns `importService`, or the call of the built-in service.
 * @experimental
 */
export function mountCallOf(packageName: string): string {
  return isBuiltInPackage(packageName) ? "defineNotificationsService" : "importService";
}
