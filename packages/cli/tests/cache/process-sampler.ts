/**
 * Samples this test process's descendants while a command runs in it, so a test can tell when
 * the check's evaluator child and the project's compiler were alive. A process is the evaluator
 * when it descends from this process and its command names `evaluator-child`, and the compiler
 * when its command names the project root and is not the evaluator, whatever its parent, so a
 * compiler left behind by a killed launcher is found too. Every process started by a process this
 * one started is recorded as well, so a test can tell that a command started none.
 */
import { spawnSync } from "node:child_process";

/** When each kind of process was first and last seen, in `performance.now()` milliseconds. */
export interface SampledLife {
  readonly evaluator: { readonly first: number; readonly last: number } | undefined;
  readonly compiler: { readonly first: number; readonly last: number } | undefined;
  /** Commands of the processes seen below this process's own children, in first-seen order. */
  readonly grandchildren: readonly string[];
}

/** One running sampler. */
export interface ProcessSampler {
  /** Stops sampling. */
  readonly stop: () => Promise<SampledLife>;
  /** @returns The process IDs of the project's compilers alive now, orphans included. */
  readonly compilers: () => readonly number[];
}

/** One listed process. */
interface Row {
  readonly pid: number;
  readonly parent: number;
  readonly command: string;
}

/**
 * Lists every process.
 * @returns Each process's ID, parent and command line.
 */
function processes(): readonly Row[] {
  const listed = spawnSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).stdout;
  return listed
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/u.exec(line))
    .filter((match) => match !== null)
    .map((match) => ({ pid: Number(match[1]), parent: Number(match[2]), command: match[3]! }));
}

/**
 * Keeps this process's descendants.
 * @param rows - Every process.
 * @returns The descendants.
 */
function descendants(rows: readonly Row[]): readonly Row[] {
  const mine = new Set([process.pid]);
  for (let grown = true; grown;) {
    grown = false;
    for (const row of rows)
      if (mine.has(row.parent) && !mine.has(row.pid)) {
        mine.add(row.pid);
        grown = true;
      }
  }
  return rows.filter((row) => row.pid !== process.pid && mine.has(row.pid));
}

/**
 * Starts sampling every few milliseconds.
 * @param projectRoot - Root whose compiler is looked for.
 * @returns The sampler.
 */
export function sampleProcesses(projectRoot: string): ProcessSampler {
  let evaluator: { first: number; last: number } | undefined;
  let compiler: { first: number; last: number } | undefined;
  const grandchildren = new Map<number, string>();
  let running = true;
  const isEvaluator = (command: string) => command.includes("evaluator-child");
  const isCompiler = (command: string) => !isEvaluator(command) && command.includes(projectRoot);
  const seen = (life: { first: number; last: number } | undefined, at: number) =>
    life === undefined ? { first: at, last: at } : { first: life.first, last: at };
  const loop = (async () => {
    while (running) {
      const at = performance.now();
      const rows = processes();
      const below = descendants(rows);
      if (below.some(({ command }) => isEvaluator(command))) evaluator = seen(evaluator, at);
      for (const row of below)
        if (row.parent !== process.pid && !grandchildren.has(row.pid))
          grandchildren.set(row.pid, row.command);
      if (rows.some(({ command }) => isCompiler(command))) compiler = seen(compiler, at);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  })();
  return {
    stop: async () => {
      running = false;
      await loop;
      return { evaluator, compiler, grandchildren: [...grandchildren.values()] };
    },
    compilers: () =>
      processes()
        .filter(({ command }) => isCompiler(command))
        .map(({ pid }) => pid),
  };
}
