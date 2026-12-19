/**
 * The questions the import commands ask (design D23, Labs): which entry or export, a prop's value, a
 * mount path, and yes or no. They are asked only at a terminal that is not CI and not `--json`;
 * otherwise there is no asker, and each command fails or skips instead of asking. Answers come from
 * the invocation's prompt driver (tests pass their own), and a cancelled prompt keeps its code.
 */
import { Effect } from "effect";
import { cliPromise, type CliAdapterError } from "../cli-errors.js";
import type { CliCommandContext } from "../main-support.js";
import { createClackPromptDriver, type PromptDriver } from "../scaffolding/index.js";

/**
 * Asks one question at a time through the invocation's prompt driver.
 * @experimental
 */
export interface ImportAsker {
  /**
   * Asks for one of several names.
   * @param message - The question.
   * @param choices - The names to choose from.
   * @returns The chosen name.
   */
  readonly choose: (
    message: string,
    choices: readonly string[],
  ) => Effect.Effect<string, CliAdapterError>;
  /**
   * Asks for text.
   * @param message - The question.
   * @param initialValue - The answer shown first, kept when the developer presses enter.
   * @returns The answer, trimmed.
   */
  readonly text: (message: string, initialValue?: string) => Effect.Effect<string, CliAdapterError>;
  /**
   * Asks yes or no.
   * @param message - The question.
   * @param initialValue - The default answer.
   * @returns The answer.
   */
  readonly confirm: (
    message: string,
    initialValue: boolean,
  ) => Effect.Effect<boolean, CliAdapterError>;
}

/**
 * The asker of an invocation, when it may ask.
 * @param context - The invocation's terminal, CI, JSON and prompt settings.
 * @returns An asker at an interactive terminal; undefined headless.
 * @experimental
 */
export function importAskerOf(context: CliCommandContext): ImportAsker | undefined {
  if (context.tty !== true || context.ci === true || context.json) return undefined;
  const driver: PromptDriver = context.promptDriver ?? createClackPromptDriver();
  return {
    choose: (message, choices) =>
      answerEffect((signal) =>
        driver.select(
          { message, options: choices.map((value) => ({ value, label: value })) },
          signal,
        ),
      ),
    text: (message, initialValue) =>
      answerEffect((signal) =>
        driver
          .text(
            {
              message,
              ...(initialValue === undefined ? {} : { initialValue, placeholder: initialValue }),
            },
            signal,
          )
          .then((answer) => answer.trim() || (initialValue ?? "")),
      ),
    confirm: (message, initialValue) =>
      answerEffect((signal) => driver.confirm({ message, initialValue }, signal)),
  };
}

/**
 * Runs one prompt as a cancellable step.
 * @typeParam Answer - What the prompt returns.
 * @param ask - The prompt, given the step's signal.
 * @returns The answer; a rejected prompt fails as `import.prompt` with its original error.
 */
function answerEffect<Answer>(ask: (signal: AbortSignal) => Promise<Answer>) {
  return cliPromise("import.prompt", ask).pipe(Effect.withSpan("Imports.ask"));
}
