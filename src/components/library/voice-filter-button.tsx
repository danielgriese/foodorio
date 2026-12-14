"use client";

import { useMutation } from "@tanstack/react-query";
import { LoaderCircleIcon, MicIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { VoiceFilterDocument } from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";
import {
  VOICE_MAX_RECORDING_SECONDS,
  VOICE_RECORDER_TYPES,
} from "@/recipes/voice-filter-limits";

import { libraryHref, type LibraryState, parseLibraryState } from "./library-state";

type Phase =
  | { kind: "idle" }
  | { kind: "recording"; seconds: number }
  | { kind: "thinking" }
  | { kind: "heard"; text: string }
  | { kind: "error"; text: string };

const NOTICE_MS = 5_000;
const BITS_PER_SECOND = 64_000;

/** Why the microphone gave no recording: a key of library.json under `voice`. */
type MicrophoneProblem = "unsupported" | "denied" | "noMicrophone";

function recorderType(): string | undefined {
  return VOICE_RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function microphoneError(error: unknown): MicrophoneProblem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError") return "noMicrophone";
  return "unsupported";
}

/**
 * Microphone button of the Recipe library. Tap to record, tap again to stop
 * (stops by itself after 15 s). The server turns the sentence into filters;
 * the result goes through the library's normal filter state, so the filter
 * chips show it. The heard sentence shows for a moment below the button.
 */
export function VoiceFilterButton({
  state,
  onApply,
}: {
  state: LibraryState;
  onApply: (next: LibraryState) => void;
}) {
  const { t } = useTranslation("library");
  const { errorMessage } = useServerMessage();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };

  const notice = (next: Phase) => {
    clearTimers();
    setPhase(next);
    timers.current.push(
      window.setTimeout(() => setPhase({ kind: "idle" }), NOTICE_MS),
    );
  };

  const { mutate } = useMutation({
    mutationFn: async ({ recording, filters }: { recording: Blob; filters: string }) =>
      graphqlClient.request({
        document: VoiceFilterDocument,
        variables: { audio: await toBase64(recording), mimeType: recording.type, filters },
      }),
    onSuccess: ({ voiceFilter }) => {
      if (voiceFilter.status === "APPLIED" && voiceFilter.filters !== null) {
        onApply(parseLibraryState(new URLSearchParams(voiceFilter.filters)));
        notice({ kind: "heard", text: voiceFilter.heard || t("voice.filtersApplied") });
      } else {
        notice({
          kind: "error",
          text: voiceFilter.heard
            ? t("voice.nothingUnderstoodHeard", { heard: voiceFilter.heard })
            : t("voice.nothingUnderstood"),
        });
      }
    },
    onError: (error) => notice({ kind: "error", text: errorMessage(error) ?? t("voice.error") }),
  });

  // Stop the microphone when the library unmounts mid-recording.
  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      const active = recorder.current;
      if (active && active.state !== "inactive") {
        active.ondataavailable = null;
        active.onstop = null;
        active.stop();
      }
      active?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function start() {
    clearTimers();

    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      notice({ kind: "error", text: t("voice.unsupported") });
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      notice({ kind: "error", text: t(`voice.${microphoneError(error)}`) });
      return;
    }

    // The filters as they are when the member starts to speak.
    const filters = libraryHref(state).split("?")[1] ?? "";
    const mimeType = recorderType();
    const next = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: BITS_PER_SECOND,
    });
    const chunks: Blob[] = [];

    next.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    next.onstop = () => {
      clearTimers();
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      const recording = new Blob(chunks, {
        type: (next.mimeType || mimeType || "audio/mp4").split(";")[0],
      });
      if (recording.size === 0) {
        notice({ kind: "error", text: t("voice.empty") });
        return;
      }
      setPhase({ kind: "thinking" });
      mutate({ recording, filters });
    };

    recorder.current = next;
    next.start();
    setPhase({ kind: "recording", seconds: 0 });

    for (let second = 1; second <= VOICE_MAX_RECORDING_SECONDS; second += 1) {
      timers.current.push(
        window.setTimeout(() => {
          if (second === VOICE_MAX_RECORDING_SECONDS) {
            stop();
          } else {
            setPhase({ kind: "recording", seconds: second });
          }
        }, second * 1_000),
      );
    }
  }

  function stop() {
    const active = recorder.current;
    if (active && active.state !== "inactive") {
      active.stop();
    }
  }

  const recording = phase.kind === "recording";
  const thinking = phase.kind === "thinking";
  const label = recording
    ? t("voice.stop")
    : thinking
      ? t("voice.reading")
      : t("voice.start");

  return (
    <div className="relative shrink-0">
      <Button
        variant="outline"
        size="icon-touch"
        aria-label={label}
        aria-pressed={recording}
        disabled={thinking}
        onClick={() => (recording ? stop() : void start())}
        className={cn(
          "size-9 rounded-full border-0 bg-transparent text-muted-foreground shadow-none hover:text-foreground",
          recording && "border-destructive/50 bg-destructive/10 text-destructive hover:bg-destructive/15",
        )}
      >
        {recording ? (
          <SquareIcon aria-hidden="true" className="size-4 fill-current" />
        ) : thinking ? (
          <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
        ) : (
          <MicIcon aria-hidden="true" />
        )}
        {recording ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-3 animate-pulse rounded-full bg-destructive"
          />
        ) : null}
      </Button>
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "absolute top-full right-0 z-30 mt-2 w-max max-w-[min(20rem,calc(100vw-2rem))] rounded-2xl border bg-popover px-3.5 py-2 text-sm text-popover-foreground shadow-lg",
          phase.kind === "idle" && "sr-only",
          phase.kind === "error" && "border-destructive/30 text-destructive",
        )}
      >
        {phase.kind === "recording"
          ? t("voice.listening", { seconds: VOICE_MAX_RECORDING_SECONDS - phase.seconds })
          : phase.kind === "thinking"
            ? t("voice.readingStatus")
            : phase.kind === "heard"
              ? t("voice.heard", { text: phase.text })
              : phase.kind === "error"
                ? phase.text
                : ""}
      </div>
    </div>
  );
}
