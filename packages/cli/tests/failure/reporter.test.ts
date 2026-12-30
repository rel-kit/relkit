/** The reporter that code outside of the CLI builds with `createReporter`. */
import { expect, it } from "vitest";
import { createReporter } from "../../src/main-support.js";

it.each([false, true])("a code and a message print as a failure does, json %s", (json) => {
  const failure = { code: "RELKIT_CLI_USAGE", message: "Unknown option." };
  const printed = (report: (reporter: ReturnType<typeof createReporter>) => void) => {
    const lines: string[] = [];
    const write = (line: string) => lines.push(line);
    report(createReporter(json, { stdout: write, stderr: write }));

    return lines;
  };

  const lines = printed((reporter) => reporter.error(failure.code, failure.message));

  expect(lines.join("\n")).toContain("RELKIT_CLI_USAGE");
  expect(lines).toEqual(printed((reporter) => reporter.failure(failure)));
});
