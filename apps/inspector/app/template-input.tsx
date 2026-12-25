"use client";

import { useEffect, useId, useState } from "react";
import { Section } from "../components/blocks/section";
import { schemaInput } from "../lib/schema-input";
import { formValues, inputIsJson, type TemplateInputNode } from "../lib/template-model";
import { cn } from "../lib/utils";
import { fieldControlClass, fieldTextareaClass, SchemaForm } from "./schema-form";

/** How long the pane waits after the last change before it renders again. */
const SETTLE_MS = 250;

const NOUNS = { email: "email", pdf: "PDF", notification: "notification" } as const;
const NO_PROBLEMS: readonly string[] = [];

/**
 * The input pane of the email, PDF and notification pages: an example picker that loads the first declared
 * example, then the form `SchemaForm` builds from the descriptor's `input`. Each change is checked
 * against the schema and handed to the page once typing settles, so the preview renders again.
 */
export function TemplateInput({
  node,
  override,
  problems = NO_PROBLEMS,
  onInput,
}: {
  readonly node: TemplateInputNode;
  /** Fields the page sets itself, such as the PDF's `theme`, merged over the form's value. */
  readonly override?: Readonly<Record<string, unknown>>;
  /** Why the application refused the last input, each beginning with its field's name. */
  readonly problems?: readonly string[];
  /** Called with the checked input, or with the reasons it does not match the schema. */
  readonly onInput: (input: unknown, errors: readonly string[]) => void;
}) {
  const id = useId();
  const json = inputIsJson(node.input);
  const [example, setExample] = useState(node.examples[0]?.name ?? "");
  const [values, setValues] = useState(() => formValues(node.input, node.examples[0]?.input));
  const [text, setText] = useState(() => JSON.stringify(node.examples[0]?.input ?? {}, null, 2));
  const [mismatches, setMismatches] = useState<readonly string[]>([]);
  const errors = mismatches.length > 0 ? mismatches : problems;

  useEffect(() => {
    const timer = setTimeout(() => {
      const built = json ? parseJson(text) : schemaInput(node.input, values);
      setMismatches(built.errors);
      if (built.errors.length > 0 || built.value === undefined) {
        onInput(undefined, built.errors);
        return;
      }
      onInput(
        override === undefined ? built.value : { ...(built.value as object), ...override },
        [],
      );
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [json, node.input, onInput, override, text, values]);

  const load = (name: string) => {
    const chosen = node.examples.find((item) => item.name === name);
    setExample(name);
    setValues(formValues(node.input, chosen?.input));
    setText(JSON.stringify(chosen?.input ?? {}, null, 2));
  };

  return (
    <Section
      aria-labelledby={`${id}-heading`}
      title={<span id={`${id}-heading`}>Input</span>}
      description="Each change renders the preview again in the application process."
    >
      <div className="grid min-w-0 gap-4">
        {node.examples.length === 0 ? (
          <p className="m-0 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
            This {NOUNS[node.kind]} declares no examples. Add one under{" "}
            <code className="font-mono">examples</code> in its descriptor to load it here.
          </p>
        ) : (
          <label className="grid min-w-0 gap-1.5" htmlFor={`${id}-example`}>
            <span className="text-xs font-medium text-foreground">Example</span>
            <select
              id={`${id}-example`}
              className={fieldControlClass}
              value={example}
              onChange={(event) => load(event.target.value)}
            >
              {node.examples.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {json ? (
          <label className="grid min-w-0 gap-1.5" htmlFor={`${id}-json`}>
            <span className="font-mono text-xs font-medium text-foreground">JSON input</span>
            <textarea
              id={`${id}-json`}
              rows={8}
              className={cn(fieldControlClass, fieldTextareaClass)}
              value={text}
              aria-invalid={errors.length > 0}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
        ) : (
          <SchemaForm
            schema={node.input}
            values={values}
            errors={errors}
            label="Input fields"
            onChange={(key, next) => setValues((current) => ({ ...current, [key]: next }))}
          />
        )}
        {errors.length > 0 ? (
          <p className="m-0 text-xs text-danger" role="alert">
            {errors.join(" ")}
          </p>
        ) : null}
      </div>
    </Section>
  );
}

function parseJson(text: string): { readonly value?: unknown; readonly errors: readonly string[] } {
  try {
    return { value: JSON.parse(text === "" ? "{}" : text), errors: [] };
  } catch {
    return { errors: ["Enter valid JSON."] };
  }
}
