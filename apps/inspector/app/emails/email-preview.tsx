"use client";

import { useState } from "react";
import { CodeBlock } from "../../components/blocks/code-block";
import { ContentTabs } from "../../components/ui/tabs";
import type { EmailPreview } from "../../lib/template-actions";
import { EMAIL_WIDTHS, formatBytes, type EmailWidth } from "../../lib/template-model";
import { SegmentedControl } from "../segmented-control";
import { EmailFrame } from "./email-frame";

type Theme = "light" | "dark";
type WidthChoice = "375" | "600" | "full";

/**
 * The rendered email: subject, sender and size above it, then the HTML in a sandboxed frame, the
 * plain text part and the HTML source, each in its own tab. The toolbar sets the frame's theme
 * and width.
 */
export function EmailPreviewPane({
  emailId,
  preview,
}: {
  readonly emailId: string;
  readonly preview: EmailPreview;
}) {
  const [theme, setTheme] = useState<Theme>("light");
  const [invert, setInvert] = useState(false);
  const [width, setWidth] = useState<EmailWidth>(600);
  const choice: WidthChoice | "" =
    width === "full"
      ? "full"
      : width === 375 || width === 600
        ? (String(width) as WidthChoice)
        : "";

  return (
    <div className="grid min-w-0 gap-3">
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
        <dt className="text-muted-foreground">Subject</dt>
        <dd className="m-0 min-w-0 font-medium break-words" data-testid="email-subject">
          {preview.subject}
        </dd>
        <dt className="text-muted-foreground">From</dt>
        <dd className="m-0 min-w-0 font-mono break-all">{preview.from ?? "Not set"}</dd>
        <dt className="text-muted-foreground">Size</dt>
        <dd className="m-0 font-mono">{formatBytes(preview.size)} of HTML</dd>
      </dl>
      {preview.tooLarge || preview.html === undefined ? (
        <p className="m-0 rounded-md border border-dashed border-border px-3 py-3 text-[13px] text-muted-foreground">
          This email's HTML is {formatBytes(preview.size)}, over the preview limit of{" "}
          {formatBytes(preview.maxPreviewBytes)}, so it is not shown. Raise{" "}
          <code className="font-mono">maxPreviewBytes</code> to preview it.
        </p>
      ) : (
        <ContentTabs
          label="Email views"
          items={[
            {
              id: "html",
              label: "HTML",
              content: (
                <div className="grid min-w-0 gap-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <SegmentedControl
                      legend="Preview theme"
                      value={theme}
                      options={[
                        { value: "light", label: "Light" },
                        { value: "dark", label: "Dark" },
                      ]}
                      onChange={setTheme}
                    />
                    <SegmentedControl
                      legend="Preview width"
                      value={choice === "" ? ("custom" as WidthChoice) : choice}
                      options={EMAIL_WIDTHS.map((item) => ({
                        value: String(item) as WidthChoice,
                        label: item === "full" ? "Full" : `${item}px`,
                      }))}
                      onChange={(next) => setWidth(next === "full" ? "full" : Number(next))}
                    />
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <input
                        type="checkbox"
                        className="size-3.5 accent-[var(--color-foreground)]"
                        checked={invert}
                        disabled={theme !== "dark"}
                        aria-describedby="email-inversion-note"
                        onChange={(event) => setInvert(event.target.checked)}
                      />
                      Emulate colour inversion
                    </label>
                  </div>
                  {theme === "dark" ? (
                    <p
                      id="email-inversion-note"
                      className="m-0 text-[11px] leading-4 text-muted-foreground"
                    >
                      Dark sets the frame's colour scheme, so the email's{" "}
                      <code className="font-mono">prefers-color-scheme</code> styles apply. The
                      inversion is an emulation: Gmail and Outlook ignore those styles in many of
                      their apps and recolour the email themselves, each in its own way, so check it
                      in those clients before relying on it.
                    </p>
                  ) : (
                    <p id="email-inversion-note" className="sr-only">
                      The inversion emulation applies in the dark theme only.
                    </p>
                  )}
                  <EmailFrame
                    html={preview.html}
                    title={`Preview of ${emailId}`}
                    width={width}
                    dark={theme === "dark"}
                    invert={invert}
                    onWidth={setWidth}
                  />
                </div>
              ),
            },
            {
              id: "text",
              label: "Plain text",
              content: (
                <CodeBlock value={preview.text ?? ""} label="plain text" maxHeight="36rem" />
              ),
            },
            {
              id: "source",
              label: "Source",
              content: <CodeBlock value={preview.html} label="HTML source" maxHeight="36rem" />,
            },
          ]}
        />
      )}
    </div>
  );
}
