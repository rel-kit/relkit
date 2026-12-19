/** Checks a request's signature with the package's own names, variable and props. */
import { defineMiddleware } from "relkit/routes";

export const verifySignature = defineMiddleware({
  dependencies: { functions: ["moyasar.status"] },
  handler: async (context, next, relkit) => {
    if (context.req.header("x-signature") !== relkit.env.MOYASAR_SECRET_KEY.slice(-4))
      return context.json({ error: "signature" }, 401);
    const { key } = await relkit.functions.moyasar.status({});
    await next();
    context.header("x-moyasar", `${relkit.props.currency}:${key}`, { append: true });
  },
});
