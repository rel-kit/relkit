/**
 * A local fake of Moyasar's payments API on 127.0.0.1, so tests never reach the network or need a
 * key. A token that starts with `tok_declined` is declined; any other is paid. It records each request.
 */
import { signBody } from "../src/services/moyasar/helpers/signature.js";

/** A request the fake received. */
export interface FakeRequest {
  readonly method: string;
  readonly path: string;
  readonly authorization: string | null;
  readonly body: Readonly<Record<string, unknown>>;
}

/** A running fake. */
export interface FakeMoyasar {
  /** The base address to set as `MOYASAR_API_URL`. */
  readonly url: string;
  /** Every request received, oldest first. */
  readonly requests: FakeRequest[];
  /** Stops the server. */
  readonly stop: () => Promise<void>;
}

/**
 * Starts the fake on a free port.
 * @returns The fake's address, its requests and how to stop it.
 * @example const moyasar = startFakeMoyasar(); await moyasar.stop();
 */
export function startFakeMoyasar(): FakeMoyasar {
  const requests: FakeRequest[] = [];
  let next = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const path = new URL(request.url).pathname;
      const body = (await request.json()) as Record<string, unknown>;
      requests.push({
        method: request.method,
        path,
        authorization: request.headers.get("authorization"),
        body,
      });
      const refund = /^\/v1\/payments\/([^/]+)\/refund$/.exec(path);
      if (refund)
        return Response.json({ id: refund[1], status: "refunded", amount: 1000, currency: "SAR" });
      if (path !== "/v1/payments") return new Response("not found", { status: 404 });
      next += 1;
      const declined = String((body.source as { token?: string }).token).startsWith("tok_declined");
      return Response.json({
        id: `pay_${next}`,
        status: declined ? "failed" : "initiated",
        amount: body.amount,
        currency: body.currency,
        source: declined
          ? { message: "Insufficient funds", transaction_url: null }
          : { message: null, transaction_url: `https://fake.moyasar.test/3ds/pay_${next}` },
      });
    },
  });
  return { url: `http://127.0.0.1:${server.port}/v1`, requests, stop: () => server.stop(true) };
}

/**
 * Builds a webhook delivery as Moyasar sends it, signed with the shared secret.
 * @param secret - The webhook secret.
 * @param delivery - The delivery's ID, type and payment.
 * @returns The body to post and its `x-moyasar-signature` header.
 * @example const { body, signature } = await signedDelivery("s", { id: "evt_1", type: "payment_paid", paymentId: "pay_1", amount: 1000 });
 */
export async function signedDelivery(
  secret: string,
  delivery: {
    readonly id: string;
    readonly type: string;
    readonly paymentId: string;
    readonly amount: number;
  },
): Promise<{ readonly body: string; readonly signature: string }> {
  const status = delivery.type === "payment_paid" ? "paid" : "failed";
  const body = JSON.stringify({
    id: delivery.id,
    type: delivery.type,
    data: {
      id: delivery.paymentId,
      status,
      amount: delivery.amount,
      source: { message: status === "failed" ? "Expired card" : null },
    },
  });
  return { body, signature: await signBody(secret, new TextEncoder().encode(body)) };
}
