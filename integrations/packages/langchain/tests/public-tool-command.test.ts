/**
 * A tool that returns a LangGraph `Command` is recognised with LangGraph's public `isCommand`, on a
 * real `Command` built by the installed `@langchain/langgraph`. The upstream-agents job runs it at
 * the lower bound and at the newest version in the range.
 */
import { ToolMessage } from "@langchain/core/messages";
import { Command } from "@langchain/langgraph";
import { expect, test } from "vitest";
import { publicToolValue } from "../src/runtime-native-public-tools.js";

test("a Command's last message is the tool's public value", () => {
  const command = new Command({
    update: {
      messages: [
        new ToolMessage({ content: "ignored", tool_call_id: "call-0" }),
        new ToolMessage({ content: '{"todos":2}', tool_call_id: "call-1" }),
      ],
    },
  });
  expect(publicToolValue(command)).toEqual({ todos: 2 });
});

test("a Command without messages completes", () => {
  expect(publicToolValue(new Command({ update: { todos: [] } }))).toEqual({ completed: true });
  expect(publicToolValue(new Command({ goto: "next" }))).toEqual({ completed: true });
});

test("a value that is not a Command keeps its content", () => {
  expect(publicToolValue({ lg_name: "Other", content: '"text"' })).toBe("text");
});
