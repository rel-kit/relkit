/** The values an importing application supplies to hello, read as `context.props`. */
import { z } from "zod";

export const props = z.object({
  greeting: z.string().default("Hello"),
  appName: z.string(),
});
