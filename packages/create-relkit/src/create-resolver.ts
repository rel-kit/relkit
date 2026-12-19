/** Resolves creation options and template choices through the prompt service while preserving headless defaults and explicit user arguments. */

import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import {
  CREATE_OPTION_DEFAULTS,
  CREATE_TEMPLATES,
  normalizeCreateOptions,
  type CreateOptions,
} from "./options.js";
import { checkCreateCapability, supportedCreateTemplates } from "./create-capabilities.js";
import { PACKAGE_MANAGERS, type PackageManagerName } from "./package-manager.js";
import { createClackPromptDriver } from "./prompt-driver.js";
import { GeneratorPrompt, generatorPromptLayer } from "./generator-prompt.js";
import { domainTry } from "./generator-errors.js";
import { runGeneratorPromise } from "./generator-runtime.js";
import { isValidPackageName } from "./validate.js";
import type { ResolveCreateContext, ResolvedCreateOptions } from "./create-resolver.types.js";
export type { ResolveCreateContext, ResolvedCreateOptions } from "./create-resolver.types.js";

/**
 * Create flags whose values bypass interactive name resolution.
 */
const VALUE_OPTIONS = new Set(["template", "directory"]);

/**
 * Resolves explicit flags and prompts for missing name, template and destination choices.
 * @param args - Existing create argument vector.
 * @param context - Existing JSON and interactivity settings.
 * @returns Options and whether any choice was prompted.
 * @remarks Generation owns final consent; Git initialization defaults to enabled without a prompt.
 */
export const resolveCreateOptionsDetailsEffect = Effect.fn("CreateResolution.resolve")(
  function* (args: readonly string[], context: ResolveCreateContext = {}) {
    const output = [...args];
    let prompted = false;
    if (context.interactive === true) {
      const prompt = yield* GeneratorPrompt;
      let name = positional(output);
      if (!name) {
        name = yield* prompt.text({
          message: "Project name",
          validate: (value) =>
            isValidPackageName(value) ? undefined : "Use a valid npm package name.",
        });
        output.unshift(name);
        prompted = true;
      }
      // `--export` selects the package template, so there is no starter to ask for.
      if (!has(output, "template") && !output.includes("--export")) {
        const tested = supportedCreateTemplates({
          examples: !output.includes("--no-examples"),
          packageManager: packageManagerChoice(output),
        });
        const strict = output.includes("--strict");
        const templates = CREATE_TEMPLATES.filter((value) => !strict || tested.includes(value));
        if (templates.length === 0)
          return yield* domainTry(() => {
            throw new Error(
              "No tested starter template matches the creation flags; remove --strict to see every template.",
            );
          });
        const template = yield* prompt.select({
          message: "Starter template",
          options: templates.map((value) => ({
            value,
            label: title(value),
            ...(tested.includes(value) ? {} : { hint: "untested" }),
          })),
          initialValue: CREATE_OPTION_DEFAULTS.template,
        });
        output.push("--template", template);
        prompted = true;
      }
      if (!has(output, "directory")) {
        const directory = yield* prompt.text({
          message: "Destination",
          initialValue: name,
          validate: (value) => (value?.trim() ? undefined : "A destination is required."),
        });
        output.push("--directory", directory);
        prompted = true;
      }
    }
    const options = yield* domainTry(() =>
      normalizeCreateOptions(output, context.json === undefined ? {} : { json: context.json }),
    );
    const warning = yield* domainTry(() =>
      checkCreateCapability(options, { strict: options.strict === true }),
    );
    return { options, prompted, warnings: warning === undefined ? [] : [warning] };
  },
  (effect) => observeExecution("generator", "create.resolve", effect),
);

/**
 * Preserves normalized creation's Promise compatibility API.
 * @param args - Existing flags.
 * @param context - Existing prompt settings.
 * @returns Explicit or prompted choices with the existing defaults for other settings.
 */
export async function resolveCreateOptions(
  args: readonly string[],
  context: ResolveCreateContext = {},
): Promise<CreateOptions> {
  return (await resolveCreateOptionsDetails(args, context)).options;
}

/**
 * Preserves detailed creation resolution with the shared interactive choices.
 * @param args - Existing flags.
 * @param context - Existing prompt settings.
 * @returns Options and whether any creation choice was requested.
 */
export function resolveCreateOptionsDetails(
  args: readonly string[],
  context: ResolveCreateContext = {},
): Promise<ResolvedCreateOptions> {
  return runGeneratorPromise(
    resolveCreateOptionsDetailsEffect(args, context).pipe(
      Effect.provide(
        generatorPromptLayer(
          context.promptDriver ?? createClackPromptDriver("RELKIT_CREATE_CANCELLED"),
        ),
      ),
    ),
    context.signal,
  );
}

/**
 * Selects only the positional name while skipping values owned by explicit options.
 * @param args - Literal flag and positional arguments.
 * @returns The first project-name argument, or undefined when all tokens are flags or flag values.
 */
function positional(args: readonly string[]): string | undefined {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === undefined) continue;
    if (value.startsWith("--")) {
      const name = value.slice(2).split("=", 1)[0];
      if (!value.includes("=") && name !== undefined && VALUE_OPTIONS.has(name)) index += 1;
    } else return value;
  }
  return undefined;
}

/**
 * Checks both separate and inline spellings of an explicit creation option.
 * @param args - Literal flag and positional arguments.
 * @param name - Supported flag name without its leading dashes.
 * @returns Whether the caller already supplied this choice.
 */
function has(args: readonly string[], name: string): boolean {
  return args.some((value) => value === `--${name}` || value.startsWith(`--${name}=`));
}

/**
 * Reads a valid `--package-manager` value before the options are normalized.
 * @param args - Literal flag and positional arguments.
 * @returns The named package manager, or undefined when none or an invalid one is given.
 */
function packageManagerChoice(args: readonly string[]): PackageManagerName | undefined {
  const index = args.findIndex(
    (value) => value === "--package-manager" || value.startsWith("--package-manager="),
  );
  if (index < 0) return undefined;
  const value = args[index]!.includes("=") ? args[index]!.split("=", 2)[1] : args[index + 1];
  return PACKAGE_MANAGERS.find((name) => name === value);
}

/**
 * Formats a declared template for its native selection label.
 * @param value - Supported choice value.
 * @returns A readable label.
 */
function title(value: string): string {
  return value.replace(/^./u, (character) => character.toUpperCase());
}
