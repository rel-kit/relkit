/**
 * The line `relkit check` and development startup print when the application sends emails or pushes:
 * `relkit dev` stores each in a local outbox and sends none, with or without an entry in
 * `providers`, until it runs with the outbox's flag. It is not a warning and fails nothing. Both
 * read the compiled application graph.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";

/** The graph fields the notes read. */
interface GraphNode {
  readonly kind?: string;
  readonly capability?: string;
  readonly profile?: string;
  readonly channels?: readonly string[];
}

/** One local outbox of `relkit dev`. */
interface LocalOutbox {
  /** Code of its note; documented in the diagnostics catalog. */
  readonly code: string;
  /** What it stores, as the line names it. */
  readonly items: string;
  /** The flag of `relkit dev` that sends them. */
  readonly flag: string;
  /** The category of `providers` that sends them. */
  readonly capability: string;
  /** An entry, as a message names one. */
  readonly entry: string;
  /** An entry, as the developer would write it. */
  readonly example: string;
  /** Whether a node of the application fills the outbox. */
  readonly filledBy: (node: GraphNode) => boolean;
}

/** The outbox of emails. */
export const EMAIL_OUTBOX: LocalOutbox = {
  code: "RELKIT_EMAIL_LOCAL_OUTBOX",
  items: "emails",
  flag: "--send-emails",
  capability: "email",
  entry: "an email entry",
  example: "providers: { email: { default: resend() } }",
  filledBy: (node) => node.kind === "email",
};

/** The outbox of pushes (Labs). */
export const PUSH_OUTBOX: LocalOutbox = {
  code: "RELKIT_PUSH_LOCAL_OUTBOX",
  items: "pushes",
  flag: "--send-push",
  capability: "push",
  entry: "a push entry",
  example: "providers: { push: { default: fcm() } }",
  filledBy: (node) => node.kind === "notification" && node.channels?.includes("push") === true,
};

/**
 * Lists the entries of `providers` that send what an outbox stores.
 * @param graphText - Compiled application graph JSON.
 * @param outbox - The outbox.
 * @returns Their keys, sorted; empty when the graph has none or does not parse.
 */
export function outboxEntryKeys(graphText: string, { capability }: LocalOutbox): readonly string[] {
  return nodesOf(graphText)
    .filter((node) => node.kind === "provider" && node.capability === capability)
    .flatMap((node) => (typeof node.profile === "string" ? [node.profile] : []))
    .sort();
}

/**
 * Says where emails or pushes go in development, naming the entry that the flag would use.
 * @param graphText - Compiled application graph JSON.
 * @param outbox - The outbox.
 * @returns The line, or undefined when the application sends none.
 */
export function outboxNote(graphText: string, outbox: LocalOutbox): string | undefined {
  if (!nodesOf(graphText).some(outbox.filledBy)) return undefined;
  const stored = `${outbox.items} go to the local outbox and are not sent; relkit dev ${outbox.flag}`;
  const entries = outboxEntryKeys(graphText, outbox).map((key) => entryPath(key, outbox));
  return entries.length === 0
    ? `${stored} needs ${outbox.entry} in providers`
    : `${stored} sends them through ${entries.join(", ")}`;
}

/**
 * Reports the lines as info diagnostics of a development `relkit check`.
 * @param graphText - Compiled application graph JSON.
 * @param mode - The mode the check ran in; a production check prints nothing.
 * @returns One info diagnostic for each outbox the application fills.
 */
export function outboxDiagnostics(
  graphText: string,
  mode: "development" | "test" | "production" = "development",
): readonly Diagnostic[] {
  if (mode === "production") return [];
  return [EMAIL_OUTBOX, PUSH_OUTBOX].flatMap((outbox) => {
    const note = outboxNote(graphText, outbox);
    if (note === undefined) return [];
    const { code, flag, entry, example } = outbox;
    return [
      createDiagnostic({
        code,
        severity: "info",
        message: note,
        suggestion: `Open the outbox in the inspector to read them. To send for real, run relkit dev ${flag} with ${entry} in providers, such as ${example}.`,
      }),
    ];
  });
}

/** Where an entry is written. The graph does not tell the flat form of `providers`, where the entry
 * `email` is `providers.email`, from the form with categories. */
function entryPath(key: string, { capability }: LocalOutbox): string {
  return key === capability ? `providers.${key}` : `providers.${capability}.${key}`;
}

function nodesOf(graphText: string): readonly GraphNode[] {
  try {
    return (JSON.parse(graphText) as { readonly nodes?: readonly GraphNode[] }).nodes ?? [];
  } catch {
    return [];
  }
}
