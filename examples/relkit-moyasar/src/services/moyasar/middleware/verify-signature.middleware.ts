/** Rejects a webhook request whose `x-moyasar-signature` is not the HMAC of its body bytes. */
import { defineMiddleware } from "relkit/routes";
import { sameSignature, signBody } from "../helpers/signature.js";

export const verifySignature = defineMiddleware({
  handler: async (context, next, relkit) => {
    const body = new Uint8Array(await context.req.arrayBuffer());
    const expected = await signBody(relkit.env.MOYASAR_WEBHOOK_SECRET, body);
    const received = context.req.header("x-moyasar-signature") ?? "";
    if (!sameSignature(received, expected)) return context.json({ error: "signature" }, 401);
    await next();
  },
});
