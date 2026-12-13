/**
 * Loads the email engine, React Email 6, on the first render. It is the one place RelKit imports
 * `react` and `react-email`, so evaluating a descriptor, `relkit check` and an application without
 * emails load neither.
 */

import { EmailEngineMissingError } from "./runtime-errors.js";

/** What RelKit uses of React and React Email. */
export interface EmailEngine {
  readonly createElement: (type: unknown, props?: unknown) => unknown;
  readonly render: (element: unknown) => Promise<string>;
  readonly toPlainText: (html: string) => string;
  readonly components: Readonly<Record<string, unknown>>;
}

let loaded: EmailEngine | undefined;
let loading: Promise<EmailEngine> | undefined;

/** The engine once `loadEmailEngine` has finished, else undefined. */
export function loadedEmailEngine(): EmailEngine | undefined {
  return loaded;
}

/**
 * Loads `react` and `react-email` once; later calls return the same engine.
 * @returns The engine.
 * @throws The import error when `react`, `react-dom` or `react-email` is not installed.
 * @example const engine = await loadEmailEngine();
 * @experimental Emails are Labs and can change in any release.
 */
export function loadEmailEngine(): Promise<EmailEngine> {
  if (loaded !== undefined) return Promise.resolve(loaded);
  loading ??= Promise.all([import("react"), import("react-email")]).then(
    ([react, email]) => {
      loaded = Object.freeze({
        createElement: react.createElement as EmailEngine["createElement"],
        render: (element: unknown) => email.render(element as never),
        toPlainText: (html: string) => email.toPlainText(html),
        components: email as unknown as Readonly<Record<string, unknown>>,
      });
      return loaded;
    },
    (cause: unknown) => {
      loading = undefined;
      throw cause;
    },
  );
  return loading;
}

/** The packages the engine needs, in install order. */
const ENGINE_PACKAGES = ["react", "react-dom", "react-email"] as const;

/**
 * Loads the engine at server start, so a missing package fails startup rather than the first send.
 * @returns The engine.
 * @throws EmailEngineMissingError naming each package that does not resolve; the package's own
 *   error when an installed package fails to load.
 * @example await ensureEmailEngine();
 * @experimental Emails are Labs and can change in any release.
 */
export async function ensureEmailEngine(): Promise<EmailEngine> {
  if (loaded !== undefined) return loaded;
  const results = await Promise.allSettled([
    import("react"),
    import("react-dom/server"),
    import("react-email"),
  ]);
  const failures = results.flatMap((result, index) =>
    result.status === "rejected" ? [{ name: ENGINE_PACKAGES[index]!, cause: result.reason }] : [],
  );
  // An installed package that fails to load is not missing: surface its own error.
  const broken = failures.find((failure) => !notFound(failure.cause));
  if (broken !== undefined) throw broken.cause;
  if (failures.length > 0)
    throw new EmailEngineMissingError(failures.map((failure) => failure.name));
  return loadEmailEngine();
}

/** Whether an import failed because the package does not resolve, on Bun and on Node. */
function notFound(error: unknown, depth = 0): boolean {
  const { code, message, cause } = (error ?? {}) as {
    code?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND") return true;
  if (typeof message === "string" && /Cannot find (module|package)/.test(message)) return true;
  return cause !== undefined && depth < 3 && notFound(cause, depth + 1);
}
