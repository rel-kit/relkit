/**
 * Runs the fixed question set (`evals/questions.yaml`) through `blume eval`: an agent CLI answers each
 * question from the documentation alone, and a judge grades the answer against the required facts.
 *
 * That costs model usage, which the owner has not approved (plan decision D11). The script therefore
 * does nothing, and exits 0, unless RELKIT_DOCS_EVAL=1 is set. Set it only with the owner's approval.
 *
 *   RELKIT_DOCS_EVAL=1 bun run eval:questions
 *   RELKIT_DOCS_EVAL=1 RELKIT_DOCS_EVAL_AGENT=claude bun run eval:questions --verbose
 *
 * Other arguments go to `blume eval` (`--threshold`, `--json`, `--timeout`). After a run, record the
 * score in `data/docs-baseline.json` (`question-set-score`) with the date, the agent and model, and the
 * number of runs. `bun test tests/eval-questions.test.ts` is the free check that the pages state the facts.
 */
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

if (process.env.RELKIT_DOCS_EVAL !== "1") {
  console.log(
    "Skipped: the question-set eval costs model usage and needs the owner's approval (plan decision D11).\n" +
      "Set RELKIT_DOCS_EVAL=1 to run it. `bun test tests/eval-questions.test.ts` checks the facts for free.",
  );
  process.exit(0);
}

const agent = process.env.RELKIT_DOCS_EVAL_AGENT;
const run = Bun.spawn(
  [
    "bun",
    "x",
    "blume",
    "eval",
    "--file",
    "evals/questions.yaml",
    ...(agent === undefined ? [] : ["--agent", agent]),
    ...process.argv.slice(2),
  ],
  { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" },
);
process.exit(await run.exited);
