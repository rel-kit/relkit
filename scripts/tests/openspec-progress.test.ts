import { describe, expect, test } from "bun:test";
import { parseOpenQuestions, parseTasks } from "../openspec-progress.js";
import { renderProgress } from "../openspec-progress/render.js";
import type { ChangeProgress } from "../openspec-progress/progress.types.js";

const tasks = `# Tasks

> A note that is not a task.

## 1. Baseline

- [x] 1.1 Record the numbers.
- [ ] 1.2 Owner: create the token.

## 2. The work

- [ ] 2.1 Do it | with a pipe.
`;

const design = `# Design

## Decisions

1. **Not a question.** Text.

## Open questions

1. **The limits.** Proposed values.
2. **The figure:** after the measurement.

## Later

1. **Ignored.** Text.
`;

const change = (name: string, markdown = tasks): ChangeProgress => ({
  name,
  path: `changes/${name}`,
  title: "A title",
  phases: parseTasks(markdown),
  openQuestions: parseOpenQuestions(design),
});

describe("openspec progress", () => {
  test("reads phases, tasks and their state", () => {
    const phases = parseTasks(tasks);
    expect(phases.map((phase) => [phase.number, phase.title, phase.tasks.length])).toEqual([
      [1, "Baseline", 2],
      [2, "The work", 1],
    ]);
    expect(phases[0]?.tasks[0]).toEqual({ id: "1.1", text: "Record the numbers.", done: true });
    expect(phases[0]?.tasks[1]?.done).toBe(false);
  });

  test("reads only the items under Open questions", () => {
    expect(parseOpenQuestions(design)).toEqual(["The limits", "The figure"]);
    expect(parseOpenQuestions("# Design\n")).toEqual([]);
  });

  test("renders counts, the current phase, owner tasks and criteria", () => {
    const text = renderProgress(
      [change("alpha")],
      [
        { name: "Works", closedBy: [["alpha", "Baseline"]] },
        { name: "Renamed", closedBy: [["alpha", "No such phase"]] },
      ],
    );
    expect(text).toContain("1 of 3 tasks done across 1 changes.");
    expect(text).toContain("| [alpha](#alpha) | 1 of 3 | in progress | 1. Baseline | 1.2 Owner");
    expect(text).toContain("- **alpha**, task 1.2: create the token.");
    expect(text).toContain("- **alpha**, open question: The limits");
    expect(text).toContain("| Works | alpha 1 | 1 of 2 | in progress |");
    expect(text).toContain('phase "No such phase" not found');
    expect(text).toContain("| 2. The work | 0 of 1 | not started |");
    expect(text).toContain("- 2.1 Do it | with a pipe.");
    expect(text.endsWith("\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
  });

  test("the same changes give the same text", () => {
    const changes = [change("alpha"), change("beta")];
    expect(renderProgress(changes, [])).toBe(renderProgress(changes, []));
  });

  test("a finished change is done and waits on nobody", () => {
    const done = { ...change("alpha", tasks.replaceAll("[ ]", "[x]")), openQuestions: [] };
    const text = renderProgress([done], []);
    expect(text).toContain("| [alpha](#alpha) | 3 of 3 | done |  |  |");
    expect(text).toContain("## Waiting on you\n\nNothing.");
  });
});
