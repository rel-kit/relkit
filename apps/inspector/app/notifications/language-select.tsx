"use client";

import { useId } from "react";
import { cn } from "../../lib/utils";
import { fieldControlClass } from "../schema-form";

/** Picks one of the languages the application writes its notifications in. */
export function LanguageSelect({
  locales,
  value,
  unset,
  onChange,
  className,
}: {
  readonly locales: readonly string[];
  readonly value: string;
  /** The label of the empty choice, which names no language; there is none without it. */
  readonly unset?: string;
  readonly onChange: (locale: string) => void;
  readonly className?: string;
}) {
  const id = useId();
  return (
    <label className={cn("grid min-w-0 gap-1.5", className)} htmlFor={id}>
      <span className="text-xs font-medium text-foreground">Language</span>
      <select
        id={id}
        className={fieldControlClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {unset === undefined ? null : <option value="">{unset}</option>}
        {locales.map((locale) => (
          <option key={locale} value={locale}>
            {locale}
          </option>
        ))}
      </select>
    </label>
  );
}
