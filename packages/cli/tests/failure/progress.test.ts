/** A progress line is gone before a result or a failure prints. */
import { beforeEach, expect, test, vi } from "vitest";

const events: string[] = [];
vi.mock("create-relkit/progress-line", () => ({
  createProgressLine: () => ({
    start: () => events.push("start"),
    message: () => undefined,
    stop: () => events.push("end"),
    error: () => events.push("end"),
    clear: () => events.push("end"),
  }),
}));

const { runCli } = await import("../../src/main.js");

beforeEach(() => {
  events.length = 0;
});

test.each([
  ["a result", ["doctor"]],
  ["a failure", ["env", "check", "--project-root", "/nonexistent"]],
])("%s prints after the line ended", async (_name, argv) => {
  const print = () => {
    events.push("print");

    return true;
  };
  const streams = [process.stdout, process.stderr].map((stream) =>
    vi.spyOn(stream, "write").mockImplementation(print),
  );
  try {
    await runCli(argv, { tty: true, ci: false, installSignalHandlers: false });
  } finally {
    streams.forEach((stream) => stream.mockRestore());
  }
  expect(events[0]).toBe("start");
  expect(events).toContain("print");
  expect(events.indexOf("end")).toBeLessThan(events.indexOf("print"));
});
