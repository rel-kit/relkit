/** Declares shared context values and resolves them without starting an HTTP server or model. */
import { createApplicationContextResolver } from "relkit/app";
import { defineConstants, defineEnv, definePrompt, envVar } from "relkit";

const environment = defineEnv({ REGION: envVar.string() });
export const limits = defineConstants(
  { maxItems: 20, region: environment.REGION },
  { id: "limits" },
);
export const supportPrompt = definePrompt(
  ["Answer using the order details.", "Do not invent delivery dates."],
  { id: "supportPrompt" },
);

export const contextResolver = createApplicationContextResolver({
  env: { REGION: "eu-west-1" },
  constants: { orders: limits },
  prompts: { support: supportPrompt },
});
