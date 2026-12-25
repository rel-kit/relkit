/** The case that looks for private values in what every operation of a push adapter says. */
import { operationsOf } from "./push-conformance-calls.js";
import {
  expectThat,
  firstMember,
  idOf,
  lacks,
  observe,
  pushContext,
  pushMessage,
} from "./push-conformance-kit.js";
import type { PushConformanceOptions, PushProviderAnswer } from "./push-conformance.types.js";

interface PrivateValue {
  readonly what: string;
  readonly value: string;
}

const REFUSALS: readonly PushProviderAnswer[] = [
  { kind: "gone" },
  { kind: "busy", retryAfterMs: 1_000 },
  { kind: "messageRefused" },
  { kind: "connectionRefused" },
  { kind: "unreachable" },
];
const LOGS = ["debug", "error", "info", "log", "warn"] as const;

/** Checks that no reason, error or log holds a key, the receiver or the text of the message. */
export async function checkPrivateValues(options: PushConformanceOptions): Promise<void> {
  const values = privateValues(options);
  const answers = REFUSALS.filter(({ kind }) => kind !== "gone" || !lacks(options, "gone"));
  for (const { name, run } of await operationsOf(options))
    for (const answer of answers) {
      const { outcome, logged } = await recordingLogs(() =>
        observe(options, answer, (adapter) => run(adapter, pushContext())).then(
          ({ result }) => ({ where: "a reason", text: reasonOf(result) }),
          (error: unknown) => ({ where: "an error", text: errorText(error) }),
        ),
      );
      for (const { where, text } of [outcome, { where: "a log", text: logged }]) {
        const leaked = values.find(({ value }) => text.includes(value));
        expectThat(
          leaked === undefined,
          `${name} put ${leaked?.what} in ${where} when the provider answered "${answer.kind}"`,
          "reasons, errors and logs without keys, receivers and text",
        );
      }
    }
}

function privateValues(options: PushConformanceOptions): readonly PrivateValue[] {
  const member = firstMember(options);
  const { title, body, data } = pushMessage();
  return [
    ...options.secrets.map((value) => ({ what: "a key of the adapter", value })),
    {
      what: member.kind === "user" ? "the user's ID" : "the address of the device",
      value: idOf(member),
    },
    { what: "the title", value: title },
    { what: "the body", value: body },
    ...Object.values(data).map((value) => ({ what: "a value of data", value })),
  ];
}

/** Runs work with the console kept from printing, and returns what it would have printed. */
async function recordingLogs<Outcome>(
  work: () => Promise<Outcome>,
): Promise<{ readonly outcome: Outcome; readonly logged: string }> {
  const lines: string[] = [];
  const originals = LOGS.map((level) => [level, console[level]] as const);
  for (const level of LOGS)
    console[level] = (...values: readonly unknown[]) =>
      void lines.push(values.map(shown).join(" "));
  try {
    const outcome = await work();
    return { outcome, logged: lines.join("\n") };
  } finally {
    for (const [level, original] of originals) console[level] = original;
  }
}

function shown(value: unknown): string {
  if (value instanceof Error) return errorText(value);
  return typeof value === "string" ? value : (JSON.stringify(value) ?? String(value));
}

/** The message of an error and of each error that caused it. */
function errorText(error: unknown): string {
  if (!(error instanceof Error)) return shown(error);
  const cause = error.cause === undefined ? "" : `\n${errorText(error.cause)}`;
  return `${error.message}${cause}`;
}

function reasonOf(result: unknown): string {
  return shown((result as { readonly reason?: unknown } | undefined)?.reason ?? "");
}
