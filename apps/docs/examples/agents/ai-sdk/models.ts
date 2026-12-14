/** The model entries of the guide's application, as `relkit.config.ts` passes them to `providers`. */
import { aiSdkModel } from "@relkit/ai-sdk";

// #region profile
export const providers = {
  ai: { default: aiSdkModel({ model: "openai/gpt-5" }) },
};
// #endregion profile
