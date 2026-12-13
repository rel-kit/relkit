/**
 * The email adapters `relkit add email --provider` can add: one row per shipped adapter. The help,
 * the prompt and the error for an unknown value all read this table, so a new adapter is one row.
 */

import type { ScaffoldDependencyName } from "create-relkit/scaffold-catalog";

/** One shipped email adapter. */
export interface EmailProviderRow {
  /** The value of `--provider`. */
  readonly value: string;
  /** The adapter's package. */
  readonly package: ScaffoldDependencyName;
  /** The factory the entry calls, imported from the package. */
  readonly factory: string;
  /** The variables the adapter reads, listed blank in the environment example. */
  readonly variables: readonly string[];
}

/** The shipped email adapters, in the order the help and the prompt list them. */
export const EMAIL_PROVIDERS: readonly EmailProviderRow[] = Object.freeze([
  { value: "resend", package: "@relkit/resend", factory: "resend", variables: ["RESEND_API_KEY"] },
  {
    value: "usesend",
    package: "@relkit/usesend",
    factory: "usesend",
    variables: ["USESEND_API_KEY"],
  },
  {
    value: "ses",
    package: "@relkit/ses",
    factory: "ses",
    variables: ["SES_REGION", "SES_ACCESS_KEY_ID", "SES_SECRET_ACCESS_KEY"],
  },
]);

/** The guide for an adapter outside the table, added to `providers` by hand. */
export const EMAIL_ADAPTER_GUIDE = "https://relkit.dev/docs/integrations/author-an-email-adapter";

/**
 * Lists the values of `--provider`.
 * @param rows - The table; tests pass their own.
 * @returns The values, in table order.
 */
export function emailProviderValues(rows: readonly EmailProviderRow[] = EMAIL_PROVIDERS): string[] {
  return rows.map((row) => row.value);
}

/** The prompt answer that keeps emails in the local outbox. */
export const NO_EMAIL_PROVIDER = "__none__";

/**
 * Lists the choices of the interactive adapter prompt: none first, then each row.
 * @param rows - The table; tests pass their own.
 * @returns The prompt options.
 */
export function emailProviderChoices(rows: readonly EmailProviderRow[] = EMAIL_PROVIDERS) {
  return [
    {
      value: NO_EMAIL_PROVIDER,
      label: "None yet",
      hint: "relkit dev and tests use the local outbox",
    },
    ...rows.map((row) => ({ value: row.value, label: row.value, hint: row.package as string })),
  ];
}

/**
 * Finds the row of a `--provider` value.
 * @param value - The value given.
 * @param rows - The table; tests pass their own.
 * @returns The row, or undefined for a value outside the table.
 */
export function emailProviderRow(
  value: string,
  rows: readonly EmailProviderRow[] = EMAIL_PROVIDERS,
): EmailProviderRow | undefined {
  return rows.find((row) => row.value === value);
}

/**
 * The message for a `--provider` value outside the table.
 * @param value - The value given.
 * @param rows - The table; tests pass their own.
 * @returns The message, naming the shipped values and the guide.
 */
export function unknownEmailProviderMessage(
  value: string,
  rows: readonly EmailProviderRow[] = EMAIL_PROVIDERS,
): string {
  return `RelKit ships no email adapter named ${value}. Use --provider with one of: ${emailProviderValues(rows).join(", ")}. To use another adapter, add it to providers in relkit.config.ts by hand: ${EMAIL_ADAPTER_GUIDE}`;
}
