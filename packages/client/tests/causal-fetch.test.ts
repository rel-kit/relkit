import { expect, test } from "bun:test";
import { withCausalFetch } from "../src/causal-fetch.ts";

test("the client keeps the latest causal token and sends it on later requests", async () => {
  const seen: (string | null)[] = [];
  const replies = ["v1.first", null, "v1.second", null];
  const fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    seen.push(new Headers(init?.headers).get("relkit-causal-token"));
    const token = replies.shift();
    return new Response("{}", { headers: token == null ? {} : { "relkit-causal-token": token } });
  }) as typeof globalThis.fetch;
  const options = withCausalFetch({ baseUrl: "http://relkit.test", fetch });
  for (let call = 0; call < 4; call += 1)
    await options.fetch!("http://relkit.test/notes", { headers: { accept: "application/json" } });
  expect(seen).toEqual([null, "v1.first", "v1.first", "v1.second"]);
});
