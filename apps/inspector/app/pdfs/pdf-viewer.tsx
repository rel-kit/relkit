"use client";

import { Download } from "lucide-react";
import { Button } from "../../components/ui/button";
import type { PdfRender } from "../../lib/template-actions";
import { formatBytes, PDF_SIZES, sizeLabel, type PdfSize } from "../../lib/template-model";
import { PdfObject, useObjectUrl } from "../resource-object-preview";
import { SegmentedControl } from "../segmented-control";

export type PdfTheme = "light" | "dark";

/**
 * The rendered PDF in the `<object>` blob viewer, with its page count, file size and Download.
 * The toolbar picks the page size, the theme and fit-to-width. A page size other than the
 * descriptor's is labelled as a preview the application does not produce.
 */
export function PdfViewer({
  pdfId,
  pdf,
  declaredSize,
  size,
  theme,
  themeField,
  fit,
  onSize,
  onTheme,
  onFit,
  onDownload,
}: {
  readonly pdfId: string;
  readonly pdf: PdfRender;
  /** The descriptor's `size`. */
  readonly declaredSize: PdfSize;
  readonly size: PdfSize;
  readonly theme: PdfTheme;
  /** Whether the input has a `theme` field, which the toggle sets. */
  readonly themeField: boolean;
  readonly fit: boolean;
  readonly onSize: (size: PdfSize) => void;
  readonly onTheme: (theme: PdfTheme) => void;
  readonly onFit: (fit: boolean) => void;
  /** Renders the document once more without the preview limit and saves it. */
  readonly onDownload: () => void;
}) {
  const url = useObjectUrl(pdf.content ?? "", "application/pdf");
  const dark = theme === "dark";
  return (
    <div className="grid min-w-0 gap-3">
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
        <dt className="text-muted-foreground">File</dt>
        <dd className="m-0 font-mono break-all">{pdf.filename}</dd>
        <dt className="text-muted-foreground">Pages</dt>
        <dd className="m-0 font-mono" data-testid="pdf-pages">
          {pdf.pages ?? "unknown"}
        </dd>
        <dt className="text-muted-foreground">Size</dt>
        <dd className="m-0 font-mono" data-testid="pdf-size">
          {formatBytes(pdf.size)}
        </dd>
      </dl>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedControl
          legend="Page size"
          value={size}
          options={PDF_SIZES.map((value) => ({ value, label: sizeLabel(value) }))}
          onChange={onSize}
        />
        <SegmentedControl
          legend="Theme"
          value={theme}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onChange={onTheme}
        />
        <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            className="size-3.5 accent-[var(--color-foreground)]"
            checked={fit}
            onChange={(event) => onFit(event.target.checked)}
          />
          Fit to width
        </label>
        {url === undefined ? (
          <Button variant="secondary" size="sm" onPress={onDownload}>
            <Download aria-hidden="true" />
            Download {pdf.filename}
          </Button>
        ) : (
          <a
            className="text-link inline-flex items-center gap-1.5 text-xs"
            href={url}
            download={pdf.filename}
          >
            <Download aria-hidden="true" className="size-3.5" />
            Download {pdf.filename}
          </a>
        )}
      </div>
      <div className="grid gap-1 text-[11px] leading-4 text-muted-foreground">
        {size === declaredSize ? null : (
          <p className="m-0 text-warning" role="note">
            Preview at {sizeLabel(size)}: the application produces {sizeLabel(declaredSize)}, so
            this page size is a preview it does not produce.
          </p>
        )}
        <p className="m-0">
          {themeField
            ? "Theme sets the input's theme field and renders the PDF again."
            : "This PDF's input has no theme field, so Theme changes only the viewer around it."}{" "}
          The content does not reflow: its pages are laid out when it renders, and zoom only scales
          them.
        </p>
      </div>
      <div
        className="rounded-md border border-border p-3"
        data-viewer-theme={theme}
        style={{ background: dark ? "#1c1c1c" : "#f4f4f5" }}
      >
        {pdf.tooLarge || url === undefined ? (
          <p
            className="m-0 rounded-md border border-dashed px-3 py-3 text-[13px]"
            style={{
              color: dark ? "#d4d4d8" : "#52525b",
              borderColor: dark ? "#3f3f46" : "#d4d4d8",
            }}
          >
            {pdf.tooLarge
              ? `This PDF is ${formatBytes(pdf.size)}, over the preview limit of ${formatBytes(pdf.maxPreviewBytes)}, so it is not shown. Download it to open it.`
              : "Loading the PDF…"}
          </p>
        ) : (
          <PdfObject
            url={url}
            fit={fit}
            label={`Preview of ${pdfId}`}
            className="min-h-[70vh] w-full rounded-sm"
          />
        )}
      </div>
    </div>
  );
}
