/** What a provider says about a push, before RelKit stores and logs it (Labs, design D8). */
import { describe, expect, it } from "vitest";
import { pushAnswerOf } from "../../src/notifications/worker/push-answer.js";

const TITLE = "Order shipped";
const BODY = "Order shipped to Ada, 12 Main St";
const URL = "https://shop.example/orders?for=Ada Hassan";

const reasonOf = (reason: string, privateValues: readonly string[]) => {
  const answer = pushAnswerOf({ status: "gone", reason }, privateValues);
  return answer.status === "gone" ? answer.reason : undefined;
};

describe("the reason of a provider", () => {
  it.each([
    ["a text that begins with another one", `Bad body: ${BODY}.`, "Bad body: [removed]."],
    ["a text it cut short", `Bad body: ${BODY.slice(0, 26)}...`, "Bad body: [removed]..."],
    ["an address as a link has it", `No ${encodeURIComponent(URL)}!`, "No [removed]!"],
    [
      "a short ID, and not its digits elsewhere",
      "HTTP 404 for 4: limit 40.",
      "HTTP 404 for [removed]: limit 40.",
    ],
    ["a text as JSON has it", 'Bad "Say \\"hello\\" to Ada".', 'Bad "[removed]".'],
    [
      "nothing of the user",
      "UNREGISTERED: the token is unknown",
      "UNREGISTERED: the token is unknown",
    ],
  ])("without what it quotes: %s", (_, reason, stored) => {
    const values = [TITLE, BODY, URL, 'Say "hello" to Ada', "4", ""];
    expect(reasonOf(reason, values)).toBe(stored);
    expect(reasonOf(reason, values.toReversed())).toBe(stored);
  });

  it("is cut to 500 characters, and a value at the cut leaves nothing of itself", () => {
    expect(reasonOf("x".repeat(600), [BODY])).toHaveLength(500);
    const cut = reasonOf(`${"x".repeat(495)}${BODY}`, [BODY]);
    expect(cut).toBe(`${"x".repeat(495)}[remo`);
  });
});
