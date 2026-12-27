"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

/** The search field of a list. It sends the text after a short pause. */
export function SearchField({
  label,
  placeholder,
  value,
  onChange,
  trailing,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  /** An icon button inside the field, at the right (the voice filter). */
  trailing?: React.ReactNode;
}) {
  const { t } = useTranslation("library");
  const [text, setText] = useState(value);
  const lastSent = useRef(value);

  // Follow outside changes, such as Back or "Clear".
  useEffect(() => {
    if (value !== lastSent.current) {
      lastSent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === lastSent.current) {
      return;
    }
    const timer = setTimeout(() => {
      lastSent.current = text;
      onChange(text);
    }, 250);
    return () => clearTimeout(timer);
  }, [onChange, text]);

  return (
    <form
      role="search"
      className="relative min-w-0 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <label htmlFor="library-search" className="sr-only">
        {label}
      </label>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id="library-search"
        type="search"
        enterKeyHint="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        className={cn("h-11 w-full rounded-full border bg-card pl-11", trailing ? (text ? "pr-20" : "pr-12") : "pr-11", " text-base shadow-card outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-search-cancel-button]:hidden")}
      />
      {trailing ? (
        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
          {text ? (
            <button
              type="button"
              aria-label={t("search.clear")}
              onClick={() => setText("")}
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </button>
          ) : null}
          {trailing}
        </div>
      ) : text ? (
        <button
          type="button"
          aria-label={t("search.clear")}
          onClick={() => setText("")}
          className="absolute top-1/2 right-0.5 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <XIcon aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </form>
  );
}
