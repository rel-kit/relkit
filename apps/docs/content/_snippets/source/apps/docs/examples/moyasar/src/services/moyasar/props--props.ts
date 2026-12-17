export const props = z.object({
  currency: z.string().default("SAR"),
  sandbox: z.boolean(),
});
