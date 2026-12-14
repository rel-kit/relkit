import { defineTransform } from "relkit/routes";
import { z } from "zod";

export const normalizeId = defineTransform({ schema: z.string().min(1) });
