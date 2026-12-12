import { cn } from "@/lib/utils";

/**
 * Foodorio mark: a bowl with a sprouting leaf on a terracotta tile.
 * The PWA icons in public/icons are rendered from the same drawing.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <rect width="64" height="64" rx="18" fill="oklch(0.55 0.155 37)" />
      <path
        d="M14 33h36a18 18 0 0 1-36 0Z"
        fill="oklch(0.99 0.006 80)"
      />
      <path
        d="M32 31c0-7 3-12 10-14-1 7-4 11-10 14Z"
        fill="oklch(0.84 0.13 85)"
      />
      <path
        d="M31 31c-1-5-4-8-9-9 0 5 3 8 9 9Z"
        fill="oklch(0.84 0.13 85)"
        opacity="0.75"
      />
    </svg>
  );
}
