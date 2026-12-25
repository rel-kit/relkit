"use client";

import { JsonText, jsonTextOf } from "../lib/schema-input";
import type { SchemaField } from "../lib/schema-model";
import { cn } from "../lib/utils";

/** The room the choices of a field need at the end of its label's row. */
export function choicesRoom(field: SchemaField, value: unknown): string {
  const choices = [offersEmpty(field, value), field.takesJson, field.nullable].filter(Boolean);
  return ROOM[choices.length] ?? "";
}

const ROOM = ["", "pr-16", "pr-28", "pr-44"];

/**
 * What a box cannot say by itself: null, the empty text apart from nothing, and JSON apart from
 * text. The choices stand on the label's row. Typing in the box clears the first two, and JSON
 * stays.
 */
export function SchemaFieldChoices({
  field,
  value,
  onChange,
}: {
  readonly field: SchemaField;
  readonly value: unknown;
  readonly onChange: (key: string, value: unknown) => void;
}) {
  const choose = (chosen: unknown) => (checked: boolean) =>
    onChange(field.key, checked ? chosen : undefined);
  const isOfferingEmpty = offersEmpty(field, value);
  if (!field.nullable && !field.takesJson && !isOfferingEmpty) return null;

  const json = jsonTextOf(field, value);
  const readAsJson = (checked: boolean) => {
    const text = json ?? (typeof value === "string" ? value : "");
    onChange(field.key, checked ? new JsonText(text) : text || undefined);
  };

  return (
    <span className="absolute -top-1 right-0 flex h-6 items-center gap-3">
      {isOfferingEmpty ? (
        <Choice field={field.key} label="empty" checked={value === ""} onChange={choose("")} />
      ) : null}
      {field.takesJson ? (
        <Choice field={field.key} label="JSON" checked={json !== undefined} onChange={readAsJson} />
      ) : null}
      {field.nullable ? (
        <Choice field={field.key} label="null" checked={value === null} onChange={choose(null)} />
      ) : null}
    </span>
  );
}

function Choice({
  field,
  label,
  checked,
  onChange,
}: {
  readonly field: string;
  readonly label: "empty" | "JSON" | "null";
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex h-6 items-center gap-1 font-mono text-[11px]",
        checked ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <input
        type="checkbox"
        className="size-3.5 shrink-0 accent-[var(--color-foreground)]"
        checked={checked}
        aria-label={`Send ${field} as ${label === "empty" ? "empty text" : label}`}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

/** The empty text is a choice only while the box is blank, since it says nothing beside a text. */
function offersEmpty({ takesEmpty }: SchemaField, value: unknown): boolean {
  return takesEmpty && (value === undefined || value === null || value === "");
}
