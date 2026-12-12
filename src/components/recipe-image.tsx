"use client";

import {
  CakeSliceIcon,
  CookingPotIcon,
  CroissantIcon,
  type LucideIcon,
  SaladIcon,
  SoupIcon,
  UtensilsCrossedIcon,
} from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { cn } from "@/lib/utils";

/** Six warm tints for generated placeholders, picked by a stable seed. */
const PLACEHOLDER_TINTS = [
  "bg-[oklch(0.9_0.05_40)] text-[oklch(0.45_0.12_37)] dark:bg-[oklch(0.32_0.05_40)] dark:text-[oklch(0.8_0.08_40)]",
  "bg-[oklch(0.92_0.06_85)] text-[oklch(0.45_0.08_70)] dark:bg-[oklch(0.33_0.05_80)] dark:text-[oklch(0.85_0.08_85)]",
  "bg-[oklch(0.9_0.04_145)] text-[oklch(0.42_0.07_150)] dark:bg-[oklch(0.3_0.04_150)] dark:text-[oklch(0.82_0.06_145)]",
  "bg-[oklch(0.9_0.035_340)] text-[oklch(0.42_0.08_340)] dark:bg-[oklch(0.3_0.04_340)] dark:text-[oklch(0.82_0.06_340)]",
  "bg-[oklch(0.9_0.025_250)] text-[oklch(0.42_0.05_250)] dark:bg-[oklch(0.3_0.03_250)] dark:text-[oklch(0.82_0.04_250)]",
  "bg-[oklch(0.91_0.04_60)] text-[oklch(0.45_0.08_55)] dark:bg-[oklch(0.32_0.04_60)] dark:text-[oklch(0.84_0.06_60)]",
];

function hash(seed: string): number {
  let value = 0;
  for (const char of seed) value = (value * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(value);
}

const GLYPHS: [RegExp, LucideIcon][] = [
  [/soup|stew|chowder|curry/, SoupIcon],
  [/salad|starter|appetizer/, SaladIcon],
  [/cake|dessert|sweet|baking|cookie|bread/, CakeSliceIcon],
  [/breakfast|brunch|pancake/, CroissantIcon],
  [/main|dinner|supper|pasta|noodle/, CookingPotIcon],
];

/** A food glyph picked from course or title words. */
function PlaceholderGlyph({ hint }: { hint: string }) {
  const text = hint.toLowerCase();
  const Icon =
    GLYPHS.find(([pattern]) => pattern.test(text))?.[1] ?? UtensilsCrossedIcon;

  return (
    <Icon
      aria-hidden="true"
      strokeWidth={1.25}
      className="absolute -right-[12%] -bottom-[12%] size-[70%] opacity-25"
    />
  );
}

/**
 * A Recipe image box with a fade-in, or a generated placeholder tile
 * (tint, food glyph, and title initial) when there is no image. Cached
 * Media already has resized variants and remote Source URLs are arbitrary
 * hosts, so Next image optimization is skipped.
 */
export function RecipeImage({
  src,
  alt,
  className,
  sizes = "(min-width: 768px) 50vw, 100vw",
  priority = false,
  seed,
  title,
  hint,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  /** Stable placeholder seed, such as the Recipe id. */
  seed?: string | number;
  /** Title for the placeholder's initial. */
  title?: string | null;
  /** Course or title words that pick the placeholder glyph. */
  hint?: string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (!showImage) {
    const key = String(seed ?? title ?? alt);
    const initial = (title ?? "").trim().charAt(0).toUpperCase();

    return (
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden",
          PLACEHOLDER_TINTS[hash(key) % PLACEHOLDER_TINTS.length],
          className,
        )}
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        <PlaceholderGlyph hint={`${hint ?? ""} ${title ?? ""}`} />
        {initial ? (
          <span className="font-heading text-5xl leading-none font-semibold opacity-80">
            {initial}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <Image
        src={src!}
        alt={alt}
        fill
        unoptimized
        // Some recipe CDNs refuse hotlinked images that carry a foreign Referer.
        referrerPolicy="no-referrer"
        priority={priority}
        sizes={sizes}
        onError={() => setFailedSrc(src ?? null)}
        className="animate-image-in object-cover"
      />
    </div>
  );
}
