/** The model profiles of the guide's application, as `relkit.config.ts` binds them. */
import { aiSdkModel } from "@relkit/ai-sdk";

// #region profile
export const model = {
  default: aiSdkModel({ model: "openai/gpt-5" }),
};
// #endregion profile
