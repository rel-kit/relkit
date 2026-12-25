"use client";

import { useEffect, useRef, useState } from "react";
import { createInspectorClient } from "../../lib/client";
import type { ActionIdentity } from "../../lib/inspector-actions";
import { notificationDetail, previewNotification } from "../../lib/notification-actions";
import { inputProblems, notificationFailure } from "../../lib/notification-model";
import type {
  InspectorNotificationDetail,
  InspectorNotificationPreview,
} from "../../lib/notification.types";

const NO_PROBLEMS: readonly string[] = [];

/**
 * Reads a notification with its whole input schema, again for each generation.
 * @param notificationId - Its ID in the graph.
 * @param generationId - The active generation; nothing is read before it is known.
 * @returns The last answer, which stays while the next one is read, and why the last read failed.
 */
export function useNotificationDetail(notificationId: string, generationId: string | undefined) {
  const [detail, setDetail] = useState<InspectorNotificationDetail>();
  const [failure, setFailure] = useState("");

  useEffect(() => {
    if (generationId === undefined) return;
    let isCurrent = true;
    notificationDetail(createInspectorClient(), notificationId)
      .then((next) => {
        if (!isCurrent) return;
        setDetail(next);
        setFailure("");
      })
      .catch((error: unknown) => {
        if (isCurrent) setFailure(notificationFailure(error));
      });
    return () => {
      isCurrent = false;
    };
  }, [generationId, notificationId]);

  return { detail, failure };
}

/** What a preview is written from. */
export interface PreviewRequest {
  readonly notificationId: string;
  readonly identity: ActionIdentity | undefined;
  /** The checked input; undefined while it does not match the schema. */
  readonly input: unknown;
  /** The language; empty for the application's default. */
  readonly locale: string;
}

/**
 * Writes the preview again when the input, the language or the generation changes. Only the last
 * request is shown, whatever order the answers come in.
 * @param request - What to preview.
 * @returns The last preview, the input fields the application refused, and any other failure.
 */
export function useNotificationPreview({
  notificationId,
  identity,
  input,
  locale,
}: PreviewRequest) {
  const [preview, setPreview] = useState<InspectorNotificationPreview>();
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [failure, setFailure] = useState("");
  const [isRendering, setIsRendering] = useState(false);
  const sequence = useRef(0);
  const generationId = identity?.generationId;
  const graphHash = identity?.graphHash;

  useEffect(() => {
    const turn = ++sequence.current;
    setProblems(NO_PROBLEMS);
    if (input === undefined || generationId === undefined || graphHash === undefined) {
      setFailure("");
      setIsRendering(false);
      return;
    }

    setIsRendering(true);
    previewNotification(
      createInspectorClient(),
      { generationId, graphHash },
      notificationId,
      input,
      locale === "" ? undefined : locale,
    )
      .then((next) => {
        if (turn !== sequence.current) return;
        setPreview(next);
        setFailure("");
      })
      .catch((error: unknown) => {
        if (turn !== sequence.current) return;
        setProblems(inputProblems(error));
        setFailure(notificationFailure(error));
      })
      .finally(() => {
        if (turn === sequence.current) setIsRendering(false);
      });
  }, [generationId, graphHash, input, locale, notificationId]);

  return { preview, problems, failure, isRendering };
}
