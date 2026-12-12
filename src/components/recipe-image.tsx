import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Recipe image box. Cached Media already has resized variants and remote
 * Source URLs are arbitrary hosts, so Next image optimization is skipped.
 */
export function RecipeImage({
  src,
  alt,
  className,
  sizes = "(min-width: 768px) 50vw, 100vw",
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <Image
        src={src}
        alt={alt}
        fill
        unoptimized
        priority={priority}
        sizes={sizes}
        className="object-cover"
      />
    </div>
  );
}
