"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { withPreviewScheme, type EmailWidth } from "../../lib/template-model";

/** The narrowest width the drag handle allows, in CSS pixels. */
const MIN_WIDTH = 280;

/**
 * The email's HTML in a sandboxed `iframe srcdoc`. The empty `sandbox` runs no script, opens no
 * window and submits no form, so a preview shows the markup and nothing else. The theme sets the
 * frame's colour scheme and pins the email's `prefers-color-scheme` queries to it; the inversion
 * is an emulation of clients that recolour an email themselves. The handle on its right edge resizes it.
 */
export function EmailFrame({
  html,
  title,
  width,
  dark,
  invert,
  onWidth,
}: {
  readonly html: string;
  readonly title: string;
  readonly width: EmailWidth;
  readonly dark: boolean;
  readonly invert: boolean;
  /** Called with the width the handle sets, in CSS pixels. */
  readonly onWidth: (width: number) => void;
}) {
  const pane = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [paneWidth, setPaneWidth] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const element = pane.current;
    if (element === null) return;
    const observer = new ResizeObserver(() => setPaneWidth(element.clientWidth));
    observer.observe(element);
    setPaneWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  const current = width === "full" ? paneWidth : Math.min(width, paneWidth || width);
  const clamp = (next: number) => Math.round(Math.max(MIN_WIDTH, Math.min(next, paneWidth)));
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const left = frame.current?.getBoundingClientRect().left;
    if (!dragging || left === undefined) return;
    onWidth(clamp(event.clientX - left));
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 50 : 10;
    if (event.key === "ArrowLeft") onWidth(clamp(current - step));
    else if (event.key === "ArrowRight") onWidth(clamp(current + step));
    else if (event.key === "Home") onWidth(clamp(MIN_WIDTH));
    else if (event.key === "End") onWidth(clamp(paneWidth));
    else return;
    event.preventDefault();
  };

  return (
    <div
      ref={pane}
      className="email-frame-pane min-w-0 overflow-hidden rounded-md border border-border bg-muted/40 p-3"
      data-theme-preview={dark ? "dark" : "light"}
    >
      <div
        ref={frame}
        className="relative mx-auto flex max-w-full"
        style={{ width: width === "full" ? "100%" : `${current}px` }}
      >
        <iframe
          className="block h-[36rem] min-w-0 flex-1 rounded-sm border border-border bg-white"
          sandbox=""
          srcDoc={withPreviewScheme(html, dark ? "dark" : "light")}
          title={title}
          style={{
            colorScheme: dark ? "dark" : "light",
            background: dark ? "#121212" : "#ffffff",
            filter: dark && invert ? "invert(1) hue-rotate(180deg)" : undefined,
          }}
        />
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the preview width"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={Math.max(MIN_WIDTH, paneWidth)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={`${Math.round(current)} pixels`}
          tabIndex={0}
          className="absolute top-0 -right-3 flex h-full w-3 cursor-col-resize items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          onKeyDown={key}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={drag}
          onPointerUp={() => setDragging(false)}
        >
          <span aria-hidden="true" className="h-8 w-1 rounded-full bg-border" />
        </div>
      </div>
    </div>
  );
}
