/** What a push entry lacks, a field RelKit sets and a wrong category are type errors that read as a
 * sentence: each names the entry and the adapter, or the category to use. */
import { beforeAll, expect, test } from "bun:test";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");
let output = "";

beforeAll(() => {
  const command = ["x", "tsc", "-p", "tests/types/registry-push-errors/tsconfig.json"];
  const result = Bun.spawnSync([process.execPath, ...command, "--pretty", "false"], {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 240_000,
  });
  output = result.stdout.toString() + result.stderr.toString();
}, 300_000);

const LACKS = "providers.push.plain (plain-push) does not support";
const SENTENCES: readonly (readonly [string, string])[] = [
  ["a broadcast", `${LACKS} audiences`],
  ["groups", `${LACKS} groups`],
  ["languages", `${LACKS} languages`],
  ["cancel", `${LACKS} cancel`],
  ["forget", `${LACKS} forget`],
  ["an identity proof", `${LACKS} identity`],
  ["provider options", `${LACKS} provider options`],
  ["a field RelKit sets", "RelKit sets app_id of providers.push.default (full-push)"],
  ["another provider's field", "'channel_id' does not exist in type"],
  ["an unknown entry", `'"marketing"' is not assignable to type '"default" | "plain"`],
  ["a wrong category", "providers.email takes email connections; this one goes in providers.push"],
  ["an unknown category", "pushes is not a category of providers: use ai, jobs, email or push"],
];

test.each(SENTENCES)("%s", (_name, sentence) => {
  expect(output).toContain(sentence);
});

test("each mistake is one error", () => {
  expect(output.match(/^\S.*error TS\d+/gm)).toHaveLength(SENTENCES.length);
});
