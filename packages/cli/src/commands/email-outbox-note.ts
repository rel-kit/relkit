/**
 * The line `relkit check` and development startup print when the application defines an email:
 * `relkit dev` stores every email in the local outbox and sends none, with or without an email
 * entry in `providers`, until it runs with `--send-emails`. It is not a warning and fails nothing.
 * Both read the compiled application graph.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";

/** Code of the note; documented in the diagnostics catalog. */
export const EMAIL_LOCAL_OUTBOX_CODE = "RELKIT_EMAIL_LOCAL_OUTBOX";

/** The graph fields this note reads. */
interface GraphNode {
  readonly kind?: string;
  readonly capability?: string;
  readonly profile?: string;
}

/**
 * Lists the email entries of `providers`.
 * @param graphText - Compiled application graph JSON.
 * @returns Their keys, sorted; empty when the graph has none or does not parse.
 */
export function emailEntryKeys(graphText: string): readonly string[] {
  try {
    const nodes = (JSON.parse(graphText) as { readonly nodes?: readonly GraphNode[] }).nodes ?? [];
    return nodes
      .filter((node) => node.kind === "provider" && node.capability === "email")
      .flatMap((node) => (typeof node.profile === "string" ? [node.profile] : []))
      .sort();
  } catch {
    return [];
  }
}

/**
 * Says where emails go in development, naming the email entry that `--send-emails` would use.
 * @param graphText - Compiled application graph JSON.
 * @returns The line, or undefined when the application defines no email.
 */
export function emailOutboxNote(graphText: string): string | undefined {
  let nodes: readonly GraphNode[];
  try {
    nodes = (JSON.parse(graphText) as { readonly nodes?: readonly GraphNode[] }).nodes ?? [];
  } catch {
    return undefined;
  }
  if (!nodes.some((node) => node.kind === "email")) return undefined;
  const entries = nodes
    .filter((node) => node.kind === "provider" && node.capability === "email")
    .map((node) => `providers.${node.profile}`)
    .sort();
  return entries.length === 0
    ? "emails go to the local outbox and are not sent; relkit dev --send-emails needs an email entry in providers"
    : `emails go to the local outbox and are not sent; relkit dev --send-emails sends them through ${entries.join(", ")}`;
}

/**
 * Reports the line as an info diagnostic of a development `relkit check`.
 * @param graphText - Compiled application graph JSON.
 * @param mode - The mode the check ran in; a production check prints nothing.
 * @returns One info diagnostic, or none.
 */
export function emailOutboxDiagnostics(
  graphText: string,
  mode: "development" | "test" | "production" = "development",
): readonly Diagnostic[] {
  const note = mode === "production" ? undefined : emailOutboxNote(graphText);
  return note === undefined
    ? []
    : [
        createDiagnostic({
          code: EMAIL_LOCAL_OUTBOX_CODE,
          severity: "info",
          message: note,
          suggestion:
            "Open the outbox in the inspector to read them. To send for real, run relkit dev --send-emails with an email entry in providers, such as providers: { email: { default: resend() } }.",
        }),
      ];
}
