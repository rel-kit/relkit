/**
 * The error `relkit check`, `relkit build` and server start report when the application defines an
 * email and the email engine is not installed: `react`, `react-dom` or `react-email` is missing
 * from the project's `node_modules`. It names the packages and the install command of the
 * project's package manager, read from its lockfile.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";

/** Code of the error; documented in the diagnostics catalog. */
export const EMAIL_ENGINE_MISSING_CODE = "RELKIT_EMAIL_ENGINE_MISSING";

/** The packages an email renders with. */
export const EMAIL_ENGINE_PACKAGES = ["react", "react-dom", "react-email"] as const;

const MANAGERS = [
  ["bun.lock", "bun add"],
  ["pnpm-lock.yaml", "pnpm add"],
  ["yarn.lock", "yarn add"],
  ["package-lock.json", "npm install"],
] as const;

/**
 * Lists the engine packages that do not resolve from a project.
 * @param projectRoot - Absolute project root.
 * @returns The missing package names, in a fixed order.
 */
export function missingEmailEnginePackages(projectRoot: string): readonly string[] {
  return EMAIL_ENGINE_PACKAGES.filter((name) => !installed(projectRoot, name));
}

/**
 * The install command of the project's package manager.
 * @param projectRoot - Absolute project root.
 * @param packages - Packages to install.
 * @returns Such as `bun add react react-dom react-email`; `npm install` without a known lockfile.
 */
export function installCommand(projectRoot: string, packages: readonly string[]): string {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const manager = MANAGERS.find(([lockfile]) => existsSync(join(directory, lockfile)));
    if (manager !== undefined) return `${manager[1]} ${packages.join(" ")}`;
    if (dirname(directory) === directory) return `npm install ${packages.join(" ")}`;
  }
}

/**
 * Reports the missing engine as an error when the application defines an email.
 * @param projectRoot - Absolute project root.
 * @param graphText - Compiled application graph JSON.
 * @returns One error diagnostic, or none.
 */
export function emailEngineDiagnostics(
  projectRoot: string,
  graphText: string,
): readonly Diagnostic[] {
  if (!hasEmails(graphText)) return [];
  const missing = missingEmailEnginePackages(projectRoot);
  if (missing.length === 0) return [];
  const command = installCommand(projectRoot, missing);
  return [
    createDiagnostic({
      code: EMAIL_ENGINE_MISSING_CODE,
      severity: "error",
      message: `The application defines an email and ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not installed.`,
      suggestion: `Run ${command}.`,
    }),
  ];
}

function hasEmails(graphText: string): boolean {
  try {
    const nodes = (
      JSON.parse(graphText) as { readonly nodes?: readonly { readonly kind?: string }[] }
    ).nodes;
    return (nodes ?? []).some((node) => node.kind === "email");
  } catch {
    return false;
  }
}

function installed(projectRoot: string, name: string): boolean {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    if (existsSync(join(directory, "node_modules", name, "package.json"))) return true;
    if (dirname(directory) === directory) return false;
  }
}
