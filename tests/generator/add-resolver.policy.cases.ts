/** Retains original policy assertions for add-resolver, registered by the owning suite. */
import { expect } from "bun:test";
import { resolveCreateOptionsDetails } from "../../packages/cli/src/scaffolding/index.ts";
import { driver } from "./add-resolver.fixture.js";
export async function case8Policy() {
  const questions: string[] = [];
  const unexpected = async (): Promise<never> => {
    throw new Error("Unexpected setup question.");
  };
  const resolved = await resolveCreateOptionsDetails(
    ["sample-app", "--template=agent", "--no-examples", "--directory=apps/sample", "--no-git"],
    {
      interactive: true,
      promptDriver: {
        ...driver({}),
        text: unexpected,
        confirm: unexpected,
        select: async (options) => {
          questions.push(options.message);
          return unexpected();
        },
      },
    },
  );
  expect(resolved.options.template).toBe("agent");
  // No release records a template without its examples, so this stays untested.
  expect(resolved.warnings).toMatchObject([{ code: "RELKIT_CREATE_UNTESTED" }]);
  // Creation asks no jobs question: a job service is added later with relkit add.
  expect(questions).toEqual([]);
}

export async function case9Policy() {
  const resolved = await resolveCreateOptionsDetails(
    ["sample-app", "--template=minimal", "--directory=sample-app"],
    {
      interactive: true,
      promptDriver: {
        ...driver({}),
        select: async () => {
          throw new Error("Unexpected setup question.");
        },
      },
    },
  );
  expect(resolved.options).not.toHaveProperty("jobs");
}

export async function case10Policy() {
  const unexpected = async (): Promise<never> => {
    throw new Error("Unexpected headless prompt.");
  };
  const resolved = await resolveCreateOptionsDetails(["sample-app"], {
    json: true,
    promptDriver: {
      ...driver({}),
      text: unexpected,
      select: unexpected,
      multiselect: unexpected,
      confirm: unexpected,
    },
  });
  expect(resolved).toMatchObject({
    prompted: false,
    options: { template: "minimal", git: true, json: true },
  });
  expect(resolved.options.jobs).toBeUndefined();
  expect(resolved.options.directory).toBeUndefined();
}
