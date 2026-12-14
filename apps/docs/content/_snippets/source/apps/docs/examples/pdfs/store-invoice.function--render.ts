dependencies: { pdfs: ["orders.invoice"], buckets: ["orders.receipts"] },
handler: async ({ orderId, customerName }, context) => {
  const pdf = await context.pdfs.orders.invoice.render({
    orderId,
    customerName,
    lines: [{ description: "Notebook", quantity: 2, unitPriceCents: 2_500 }],
  });
  // { bytes, filename, contentType: "application/pdf" } fits a bucket's put as it is.
  await context.buckets.orders.receipts.put(pdf.filename, pdf.bytes, {
    contentType: pdf.contentType,
  });
