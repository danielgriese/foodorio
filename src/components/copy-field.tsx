"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copy-text";
import { cn } from "@/lib/utils";

/**
 * A value a member pastes elsewhere, shown in full (it wraps, so a long
 * address or token stays readable on a phone) with a Copy button. A tap on
 * the value selects all of it.
 */
export function CopyField({
  label,
  value,
  copyLabel,
  className,
}: {
  label: string;
  value: string;
  copyLabel?: string;
  className?: string;
}) {
  const { t } = useTranslation("household");
  const id = useId();
  const valueRef = useRef<HTMLPreElement>(null);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span id={id} className="text-sm font-medium">
        {label}
      </span>
      <pre
        ref={valueRef}
        aria-labelledby={id}
        data-testid={`copy-value-${label}`}
        className="rounded-xl border border-input bg-background px-3.5 py-2.5 font-mono text-sm leading-5 break-all whitespace-pre-wrap text-foreground select-all"
      >
        {value}
      </pre>
      <Button
        type="button"
        variant="outline"
        size="touch"
        className="self-start bg-card"
        onClick={async () => {
          const copied = await copyText(value, valueRef.current);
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
        <span aria-live="polite">
          {state === "copied"
            ? t("actions.copied", { ns: "common" })
            : (copyLabel ?? t("actions.copy", { ns: "common" }))}
        </span>
      </Button>
      {state === "failed" ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("copy.failed")}
        </p>
      ) : null}
    </div>
  );
}
