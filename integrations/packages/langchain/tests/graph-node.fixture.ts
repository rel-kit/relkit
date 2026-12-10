/** Creates isolated native graph node fixtures; each caller owns the returned model, state and provider observations. */

import { s } from "relkit/schema";

export const input = s.object({ summary: s.string() });

export const output = s.object({ approved: s.boolean() });
