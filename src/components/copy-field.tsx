"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copy-text";
import { cn } from "@/lib/utils";

/** A read-only value with a Copy button, for things a member pastes elsewhere. */
export function CopyField({
  label,
  value,
  multiline = false,
  copyLabel = "Copy",
  className,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  copyLabel?: string;
  className?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const fieldClass =
    "w-full min-w-0 rounded-xl border border-input bg-background px-3.5 font-mono text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className={cn("flex gap-2", multiline ? "flex-col" : "items-center")}>
        {multiline ? (
          <textarea
            id={id}
            ref={inputRef}
            readOnly
            value={value}
            rows={value.split("\n").length}
            onFocus={(event) => event.currentTarget.select()}
            className={cn(fieldClass, "resize-none py-2.5 leading-5")}
          />
        ) : (
          <input
            id={id}
            ref={inputRef}
            readOnly
            value={value}
            onFocus={(event) => event.currentTarget.select()}
            className={cn(fieldClass, "h-11")}
          />
        )}
        <Button
          type="button"
          variant="outline"
          size="touch"
          className={cn("shrink-0 bg-card", multiline && "self-start")}
          onClick={async () => {
            const copied = await copyText(value, inputRef.current);
            setState(copied ? "copied" : "failed");
            if (copied) {
              setTimeout(() => setState("idle"), 2000);
            }
          }}
        >
          {state === "copied" ? (
            <CheckIcon data-icon="inline-start" aria-hidden="true" />
          ) : (
            <CopyIcon data-icon="inline-start" aria-hidden="true" />
          )}
          <span aria-live="polite">{state === "copied" ? "Copied" : copyLabel}</span>
        </Button>
      </div>
      {state === "failed" ? (
        <p role="status" className="text-sm text-muted-foreground">
          This browser did not allow copying. Select the text and copy it yourself.
        </p>
      ) : null}
    </div>
  );
}
