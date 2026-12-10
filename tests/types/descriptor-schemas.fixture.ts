/** Shares the exact original output schema instance across descriptor type cohorts. */
import { s } from "relkit/schema";
export const output = s.object({ ok: s.boolean() });
