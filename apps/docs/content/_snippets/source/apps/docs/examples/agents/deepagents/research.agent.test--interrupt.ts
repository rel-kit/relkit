await expect(
  invokeAgent({ ...common, input: { message: "Is order o1 in stock?" } }),
).rejects.toBeInstanceOf(GraphInterruptedError);

const output = await invokeAgent({
  ...common,
  input: { decisions: [{ type: "approve" }] },
  resume: true,
});
