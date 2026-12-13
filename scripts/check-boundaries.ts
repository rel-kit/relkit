/** Checks every workspace's package/import ownership and source scope; documentation build-only edges have a separate finite policy. */
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import * as ts from "relkit-typescript";
import {
  dependencyName,
  descriptorPackages,
  descriptorRuntimeDependencies,
  discoverScopes,
  importReferences,
  internalRuntimePackages,
  isFixtureForbidden,
  isFrameworkRuntime,
  isWithin,
  moduleOwnerName,
  nodeBuiltins,
  publicApplicationPackages,
  readManifest,
  relkitAreaOwner,
} from "./boundary-imports";
import { areaViolation } from "./boundary-areas";
import { dependencyDirectionViolations, integrationPackageNames } from "./boundary-directions";
import { scanScope } from "./scope-scan";
import { isDocumentationBuildImport } from "./docs-build-imports.js";
import type { ImportReference, Scope } from "./boundary-imports";
import type { Violation } from "./check-boundaries.types.js";

/** Classifies one import without resolving or evaluating the target module.
 * @param root - Repository or guardrail fixture root.
 * @param scopes - Discovered workspace owners.
 * @param integrationNames - Independently published integration package names.
 * @param owner - Importing workspace scope.
 * @param file - Absolute source filename.
 * @param sourceFile - Parsed native TypeScript source.
 * @param reference - Literal import extracted from that source.
 * @returns All applicable diagnostics for this single source edge.
 */
function reportImport(
  root: string,
  scopes: Scope[],
  integrationNames: ReadonlySet<string>,
  owner: Scope,
  file: string,
  sourceFile: ts.SourceFile,
  reference: ImportReference,
): Violation[] {
  const packageDependency = dependencyName(reference.specifier);
  const ownerName = relkitAreaOwner(root, file) ?? owner.manifest?.name ?? owner.path;
  const location = sourceFile.getLineAndCharacterOfPosition(reference.position);
  const base = {
    file: relative(root, file),
    line: location.line + 1,
    column: location.character + 1,
  };
  const violations: Violation[] = [];
  const add = (rule: string, message: string): void => {
    violations.push({ ...base, rule, message });
  };

  if (reference.specifier.startsWith(".")) {
    const target = resolve(dirname(file), reference.specifier);
    const targetScope = scopes.find((scope) => scope !== owner && isWithin(scope.root, target));
    if (targetScope) {
      add(
        "cross-package-relative-import",
        `${ownerName} imports ${targetScope.manifest?.name ?? targetScope.path} through "${reference.specifier}"`,
      );
    }
  }
  // Inside relkit, a relative import into another area depends on that area.
  const areaTarget = reference.specifier.startsWith(".")
    ? relkitAreaOwner(root, resolve(dirname(file), reference.specifier))
    : undefined;
  const dependency =
    areaTarget !== undefined && areaTarget !== ownerName && relkitAreaOwner(root, file)
      ? areaTarget
      : moduleOwnerName(reference.specifier);
  if (!dependency) return violations;
  // The specifier the relative import stands for, such as `relkit/observability/telemetry`.
  const areaSpecifier =
    dependency === areaTarget
      ? `${areaTarget}/${relative(resolve(root, "packages/relkit/src", areaTarget.slice("relkit/".length)), resolve(dirname(file), reference.specifier)).replace(/\.(?:js|ts)$/, "")}`
      : reference.specifier;
  if (
    packageDependency &&
    owner.manifest &&
    packageDependency !== owner.manifest.name &&
    packageDependency !== "bun" &&
    !(reference.specifier === "mdx/types" && owner.declaredDependencies.has("@types/mdx")) &&
    !nodeBuiltins.has(packageDependency) &&
    !owner.declaredDependencies.has(packageDependency)
  ) {
    add(
      "undeclared-dependency",
      `${ownerName} imports undeclared dependency "${packageDependency}" via "${reference.specifier}"`,
    );
  }
  if (
    descriptorPackages.has(ownerName) &&
    isFrameworkRuntime(dependency) &&
    !descriptorRuntimeDependencies.get(ownerName)?.has(dependency) &&
    !descriptorRuntimeDependencies.get(ownerName)?.has(areaSpecifier)
  ) {
    add("descriptor-runtime-import", `${ownerName} imports runtime package "${dependency}"`);
  }
  if (
    ownerName === "relkit/graph" &&
    (dependency === "hono" ||
      dependency.startsWith("@hono/") ||
      dependency === "relkit/runtime-hono")
  ) {
    add("graph-hono-import", `relkit/graph imports Hono package "${dependency}"`);
  }
  const area = areaViolation(ownerName, owner.path, base.file, dependency);
  if (area) add(area.rule, area.message);
  const fixturePackage = scopes.find((scope) => scope.path === "examples/commerce")?.manifest?.name;
  if (
    owner.path === "apps/inspector" &&
    (publicApplicationPackages.has(dependency) ||
      internalRuntimePackages.has(dependency) ||
      integrationNames.has(dependency) ||
      dependency === fixturePackage ||
      dependency === "effect" ||
      dependency.startsWith("@effect/") ||
      dependency === "hono" ||
      dependency.startsWith("@hono/") ||
      dependency.startsWith("@pulumi/"))
  ) {
    add(
      "inspector-runtime-application-import",
      `apps/inspector imports runtime/application package "${dependency}"`,
    );
  }
  if (
    (owner.path === "examples/commerce" || owner.path.startsWith("templates/")) &&
    isFixtureForbidden(dependency) &&
    !(owner.path === "templates/default" && dependency === "next") &&
    !integrationNames.has(dependency)
  ) {
    add(
      "fixture-template-internal-import",
      `${owner.path} imports internal package "${dependency}"`,
    );
  }
  return violations;
}

/** Scans current native source without evaluating application or SDK modules.
 * @param root - Repository or owned guardrail fixture.
 * @returns File/root counts and all package boundary diagnostics.
 */
function checkBoundaries(root: string): { files: number; roots: number; violations: Violation[] } {
  const rootManifest = readManifest(resolve(root, "package.json"));
  if (!rootManifest?.workspaces) throw new Error(`No workspace manifest found at ${root}`);
  const scopes = discoverScopes(root, rootManifest);
  const integrationNames = integrationPackageNames(scopes);
  const violations: Violation[] = dependencyDirectionViolations(root, scopes);
  let files = 0;

  for (const owner of scopes) {
    if (
      owner.path === "packages/relkit" &&
      owner.declaredDependencies.has("@react-email/components")
    )
      violations.push({
        file: relative(root, resolve(owner.root, "package.json")),
        line: 1,
        column: 1,
        rule: "email-engine-dependency",
        message:
          "relkit depends on @react-email/components; it re-exports the components of react-email",
      });
    const paths = [...new Bun.Glob("**/*.{ts,tsx,mts,cts}").scanSync({ cwd: owner.root })]
      .filter((path) => !/(^|\/)(dist|node_modules|\.turbo|\.relkit|\.blume)(\/|$)/.test(path))
      .filter((path) => owner.path !== "apps/docs" || !path.startsWith("content/_snippets/"))
      .sort();
    for (const path of paths) {
      const file = resolve(owner.root, path);
      const sourceFile = ts.createSourceFile(
        file,
        readFileSync(file, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      files += 1;
      for (const reference of importReferences(sourceFile)) {
        if (reference.specifier.startsWith(".")) {
          const target = relative(root, resolve(dirname(file), reference.specifier));
          if (isDocumentationBuildImport(relative(root, file), target)) continue;
        }
        violations.push(
          ...reportImport(root, scopes, integrationNames, owner, file, sourceFile, reference),
        );
      }
    }
  }
  violations.sort((left, right) =>
    `${left.file}:${left.line}:${left.column}:${left.rule}`.localeCompare(
      `${right.file}:${right.line}:${right.column}:${right.rule}`,
    ),
  );
  return { files, roots: scopes.length, violations };
}

/** Reports every current package/source violation and sets the native command status.
 * @returns Normally after printing the scan result.
 */
function main(): void {
  const root = resolve(process.argv[2] ?? resolve(import.meta.dir, ".."));
  const result = checkBoundaries(root);
  const violations = [...result.violations, ...scanScope(root)];
  for (const violation of violations) {
    console.error(
      `${violation.file}:${violation.line}:${violation.column} [${violation.rule}] ${violation.message}`,
    );
  }
  if (violations.length > 0) {
    console.error(`Boundary/scope check failed with ${violations.length} violation(s).`);
    process.exitCode = 1;
    return;
  }
  console.log(`Boundary check passed (${result.roots} roots, ${result.files} TypeScript files).`);
}

main();
