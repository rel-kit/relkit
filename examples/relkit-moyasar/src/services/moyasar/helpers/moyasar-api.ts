/** Calls Moyasar's REST API with the secret key, and reads the fields of a payment the service uses. */
import { z } from "zod";

/** Where the API is and the key that opens it. */
export interface MoyasarAccount {
  /** The API's base address, such as `https://api.moyasar.com/v1`, with or without a trailing slash. */
  readonly url: URL;
  /** The secret key, sent as the Basic auth user name. */
  readonly secretKey: string;
}

/** The status the service records for a status Moyasar reports. */
export type PaymentStatus = "initiated" | "paid" | "failed";

/**
 * Narrows Moyasar's payment status to the three the service records.
 * @param status - The status in Moyasar's answer.
 * @returns `paid` or `failed` as reported, and `initiated` for any status still in progress.
 * @example statusOf("authorized"); // "initiated"
 */
export function statusOf(status: string): PaymentStatus {
  return status === "paid" || status === "failed" ? status : "initiated";
}

/** The fields of a Moyasar payment the service reads. */
export const moyasarPayment = z.object({
  id: z.string(),
  status: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  source: z
    .object({ message: z.string().nullish(), transaction_url: z.string().nullish() })
    .nullish(),
});

/** A payment as Moyasar returns it. */
export type MoyasarPayment = z.infer<typeof moyasarPayment>;

/**
 * Posts a JSON body to the API and returns the payment it answers with.
 * @param account - The API's address and secret key.
 * @param path - The path after the base address, such as `/payments`.
 * @param body - The request body.
 * @returns The payment in the response.
 * @throws Error when the API answers with a status other than 2xx, or with no payment.
 * @example const payment = await postPayment(account, "/payments", { amount: 1000 });
 */
export async function postPayment(
  account: MoyasarAccount,
  path: string,
  body: Readonly<Record<string, unknown>>,
): Promise<MoyasarPayment> {
  const base = account.url.href.replace(/\/$/, "");
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${account.secretKey}:`)}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Moyasar answered ${response.status} on ${path}.`);
  return moyasarPayment.parse(await response.json());
}
