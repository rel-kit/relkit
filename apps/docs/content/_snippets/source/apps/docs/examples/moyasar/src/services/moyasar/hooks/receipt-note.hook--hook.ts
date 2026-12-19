export const receiptNote = exportService.hook({
  description: "Returns the note printed on a receipt.",
  input: z.object({ orderId: z.string() }),
  output: z.string(),
  default: () => "Thank you",
});
