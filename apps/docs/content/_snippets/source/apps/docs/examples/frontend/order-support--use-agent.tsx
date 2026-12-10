const support = useAgent("orders.order-support");
async function askSupport() {
  setFailure("");
  try {
    await support.send("Where is order demo-1?", { threadId });
  } catch (error) {
    setFailure(String(error));
  }
}
