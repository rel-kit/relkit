"use client";

import { useId } from "react";
import { cn } from "../lib/utils";

/**
 * A row of native radio buttons drawn as one control, such as the preview's theme or width. A
 * radio group keeps one tab stop and moves with the arrow keys; the legend names the group.
 */
export function SegmentedControl<Value extends string>({
  legend,
  options,
  value,
  onChange,
  className,
}: {
  readonly legend: string;
  readonly options: readonly { readonly value: Value; readonly label: string }[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
  readonly className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn("m-0 flex min-w-0 items-center gap-2 border-0 p-0", className)}>
      <legend className="float-left mr-1 p-0 text-[11px] font-medium text-muted-foreground">
        {legend}
      </legend>
      <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative cursor-default rounded-[5px] px-2 py-0.5 font-mono text-[11px] text-muted-foreground has-[:checked]:bg-card has-[:checked]:text-foreground has-[:checked]:shadow-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/60"
          >
            <input
              type="radio"
              className="absolute inset-0 m-0 cursor-default opacity-0"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
