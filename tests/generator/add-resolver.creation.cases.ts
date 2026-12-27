/** Retains original creation assertions for add-resolver, registered by the owning suite. */
import { expect } from "bun:test";
import { checkCreateCapability } from "../../packages/create-relkit/src/create-capabilities.js";
import {
  resolveCreateOptionsDetails,
  type PromptDriver,
} from "../../packages/cli/src/scaffolding/index.ts";
import { driver } from "./add-resolver.fixture.js";
export async function case5Creation() {
  const questions: string[] = [];
  const unexpected = async (): Promise<never> => {
    throw new Error("Unexpected setup question.");
  };
  const prompt: PromptDriver = {
    ...driver({}),
    select: async (options) => {
      questions.push(options.message);
      if (options.initialValue === undefined) throw new Error("Missing initial selection.");
      return options.initialValue;
    },
    multiselect: unexpected,
    confirm: unexpected,
    text: async (options) => {
      questions.push(options.message);
      if (options.message === "Destination") {
        expect(options.initialValue).toBe("sample-app");
        expect(options.validate?.("")).toBe("A destination is required.");
        expect(options.validate?.("sample-app")).toBeUndefined();
      }
      return "sample-app";
    },
  };
  const resolved = await resolveCreateOptionsDetails([], {
    interactive: true,
    promptDriver: prompt,
  });
  expect(questions).toEqual(["Project name", "Starter template", "Destination"]);
  // The defaults are untested on this Bun until versioning measures the release on it.
  const untested = checkCreateCapability({ template: "minimal", examples: true });
  expect(resolved).toEqual({
    prompted: true,
    options: {
      name: "sample-app",
      template: "minimal",
      install: true,
      git: true,
      examples: true,
      directory: "sample-app",
      forceEmptyDirectory: false,
      json: false,
    },
    warnings: untested === undefined ? [] : [untested],
  });
}

export async function case6Creation() {
  const unexpected = async (): Promise<never> => {
    throw new Error("Unexpected setup question.");
  };
  const prompt: PromptDriver = {
    ...driver({}),
    text: unexpected,
    select: unexpected,
    multiselect: unexpected,
    confirm: unexpected,
  };
  const args = [
    "sample-app",
    "--template",
    "api",
    "--directory",
    "apps/sample",
    "--no-install",
    "--no-git",
    "--no-examples",
  ];
  const resolved = await resolveCreateOptionsDetails(args, {
    interactive: true,
    promptDriver: prompt,
  });
  expect(resolved.options).toMatchObject({ template: "api" });
  expect(resolved.options).not.toHaveProperty("jobs");
  expect(resolved.warnings).toEqual([
    {
      code: "RELKIT_CREATE_UNTESTED",
      message: expect.stringContaining("template=api/examples=off"),
      docs: "https://relkit.dev/docs/errors/relkit-create-untested",
    },
  ]);
  await expect(
    resolveCreateOptionsDetails([...args, "--strict"], { interactive: true, promptDriver: prompt }),
  ).rejects.toMatchObject({ code: "RELKIT_CREATE_UNTESTED" });
}

export async function case7Creation() {
  const resolved = await resolveCreateOptionsDetails(["sample-app"], {
    interactive: true,
    promptDriver: driver({
      select: { "Starter template": "minimal" },
      text: { Destination: "apps/sample-api" },
    }),
  });
  expect(resolved).toMatchObject({
    prompted: true,
    options: {
      name: "sample-app",
      template: "minimal",
      directory: "apps/sample-api",
      git: true,
    },
  });
  expect(resolved.options.jobs).toBeUndefined();
}
