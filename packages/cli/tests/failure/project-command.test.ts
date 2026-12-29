/** What `relkit check` and `relkit build` print when their result has no finding. */
import { expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { executeProjectEffect } from "../../src/command-project.js";
import { emptyCheckOutputs } from "../../src/commands/check-support.js";
import { createReporter } from "../../src/cli-reporter.js";
import { CliProject } from "../../src/services/project.service.js";

const failed = { ok: false, projectRoot: "/project", diagnostics: [] };
const project = Layer.succeed(
  CliProject,
  CliProject.of({
    check: () =>
      Effect.succeed({
        ...failed,
        activatable: false,
        generatedDirectory: "/project/.relkit/generated",
        outputs: emptyCheckOutputs([]),
      }),
    build: () =>
      Effect.succeed({ ...failed, buildDirectory: "/project/.relkit/build", artifacts: [] }),
  }),
);

for (const command of ["check", "build"] as const) {
  it.effect(`a ${command} without a finding still names a code`, () =>
    Effect.gen(function* () {
      const lines: string[] = [];
      const io = { stdout: (line: string) => lines.push(line), stderr: () => undefined };
      const status = yield* executeProjectEffect(
        { command, args: [] },
        {
          command,
          args: [],
          json: false,
          signal: new AbortController().signal,
          reporter: createReporter(false, io),
          log: () => undefined,
          cwd: "/project",
        },
      );

      expect(status).toBe(1);
      expect(lines.join("\n")).toContain(
        `error RELKIT_${command.toUpperCase()}_FAILED: The ${command} stopped without saying why.`,
      );
    }).pipe(Effect.provide(project)),
  );
}
