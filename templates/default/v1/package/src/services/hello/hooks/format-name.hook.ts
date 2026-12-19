/** A hook the importing application may write; without one, its default runs. */
import { exportService } from "relkit/services";
import { z } from "zod";

export const formatName = exportService.hook({
  description: "Returns the name as the greeting shows it.",
  input: z.object({ name: z.string() }),
  output: z.string(),
  default: ({ name }) => name,
});
