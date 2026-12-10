import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const build = () =>
  defineFunction({
    input: s.object({ value: s.string() }),
    output: s.object({ value: s.string() }),
    handler: async (input) => input,
  });

export default build();
