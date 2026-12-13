"use client";

import { ClockIcon, PartyPopperIcon, UtensilsIcon } from "lucide-react";
import {
  animate,
  motion,
  type MotionValue,
  type PanInfo,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import Link from "next/link";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { QuickPicksQuery } from "@/graphql/generated/graphql";
import { useEnumLabel } from "@/i18n/enum-labels";
import { useUiLanguage } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { firstSourcePlayback, watchOnInstagramOnly } from "@/sources/instagram-embed";

import { InstagramPlayButton, InstagramPlayer, InstagramWatchLink } from "./instagram-player";
import { StoredVideoPlayer } from "./stored-video-player";
import { cardImageUrl, recipeSourceLabel } from "./recipe-card";
import { formatMinutes } from "./recipe-content-model";
import { releaseDirection, SWIPE_DISTANCE, type SwipeDirection } from "./quick-picks-swipe";
import { RecipeImage } from "./recipe-image";

export type { SwipeDirection };

/**
 * The Quick picks card stack: the top card follows a horizontal drag, tilts,
 * and shows a "Cook soon" or "Not now" stamp. The next card waits under it
 * and grows while the top card leaves. The deck owner decides what an
 * answer does; this module only moves cards.
 */

export type DeckCard = QuickPicksQuery["quickPicks"][number];

/** How much of the finger's vertical movement the card follows. */
const VERTICAL_GIVE = 0.15;
const MAX_TILT_DEGREES = 8;
/** Where the stamps reach full strength. */
const STAMP_FULL_AT = 100;

const FLY_OUT = { duration: 0.3, ease: [0.25, 0.8, 0.4, 1] } as const;
const SPRING_BACK = { type: "spring", stiffness: 520, damping: 34 } as const;
const FADE = { duration: 0.15 } as const;

/** The top card's moves, for the buttons and the keys. */
export type TopCardHandle = {
  /** Fly the card out (or fade it with reduced motion). Resolves when it is gone. */
  flyOut: (direction: SwipeDirection) => Promise<void>;
  /** Bring the card back to the middle. */
  springBack: () => Promise<void>;
};

/** "Ada", "Ada and Ben", "Ada, Ben and Cleo". */
function useNamesText() {
  const { t } = useTranslation("picks");

  return (names: string[]): string =>
    names.length <= 1
      ? (names[0] ?? "")
      : t("card.nameList", {
          first: names.slice(0, -1).join(", "),
          last: names.at(-1),
        });
}

/** Loads an image into the browser cache, so a later card shows it at once. */
export function usePreloadImage(src: string | null | undefined) {
  useEffect(() => {
    if (!src) return;
    const image = new window.Image();
    image.referrerPolicy = "no-referrer";
    image.src = src;
  }, [src]);
}

function CardFace({
  recipe,
  match,
  playing,
  onPlayingChange,
  interactive,
}: {
  recipe: DeckCard;
  match: boolean;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  interactive: boolean;
}) {
  const { t } = useTranslation("picks");
  const language = useUiLanguage();
  const label = useEnumLabel();
  const namesText = useNamesText();
  const voters = recipe.cookSoonVoters ?? [];
  const meta = [
    recipe.course ? label("course", recipe.course) : null,
    recipeSourceLabel(recipe, language),
  ]
    .filter(Boolean)
    .join(" · ");
  const time = formatMinutes(recipe.totalTimeMinutes, language);
  const playback = firstSourcePlayback([recipe.source, ...(recipe.alsoSeenOn ?? [])]);
  const embed = playback?.embed ?? null;
  // Instagram's embed has no video for this post: link to Instagram instead.
  const watchOnly = watchOnInstagramOnly(playback);
  const image = cardImageUrl(recipe);

  return (
    <>
      <div className="relative min-h-40 flex-1 [&_img]:pointer-events-none">
        <RecipeImage
          src={image}
          alt=""
          seed={recipe.id}
          title={recipe.title}
          hint={recipe.course}
          priority
          sizes="(min-width: 640px) 480px, 100vw"
          className="absolute inset-0 size-full"
        />
        {time ? (
          <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-sm font-medium text-white backdrop-blur-md">
            <ClockIcon aria-hidden="true" className="size-4" />
            {time}
          </span>
        ) : null}
        {voters.length > 0 && !match ? (
          <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-semibold text-primary shadow-sm">
            <UtensilsIcon aria-hidden="true" className="size-4" />
            {t("card.wants", { count: voters.length, names: namesText(voters) })}
          </span>
        ) : null}
        {embed && interactive && !match && watchOnly ? (
          <InstagramWatchLink
            embed={embed}
            size="icon"
            className="absolute right-3 bottom-3"
          />
        ) : null}
        {embed && interactive && !match && !watchOnly ? (
          <InstagramPlayButton
            embed={embed}
            stored={Boolean(playback?.videoUrl)}
            size="icon"
            onPlay={() => onPlayingChange(true)}
            className="absolute right-3 bottom-3"
          />
        ) : null}
        {embed && interactive && playing && !match && !watchOnly ? (
          // Plays over the photo, inside the card. The swipe is off while it
          // plays; "Cook soon" and "Not now" stay below and work as usual.
          // The card leaving unmounts the player, which stops the video.
          playback?.videoUrl ? (
            <StoredVideoPlayer
              src={playback.videoUrl}
              poster={image}
              title={recipe.title}
              postUrl={embed.postUrl}
              fill
              onClose={() => onPlayingChange(false)}
              className="absolute inset-0 bg-card p-2 pb-0"
            />
          ) : (
            <InstagramPlayer
              embed={embed}
              title={recipe.title}
              fill
              onClose={() => onPlayingChange(false)}
              className="absolute inset-0 bg-card p-2 pb-0"
            />
          )
        ) : null}
        {match ? (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-primary/90 p-6 text-center text-primary-foreground"
          >
            <PartyPopperIcon aria-hidden="true" className="size-12" />
            <p className="font-heading text-4xl font-semibold">{t("card.match")}</p>
            <p className="text-lg">
              {voters.length === 1
                ? t("card.matchBoth", { names: namesText(voters) })
                : t("card.matchAll", { names: namesText(voters) })}
            </p>
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 p-4">
        <h2 className="line-clamp-2 font-heading text-2xl leading-7 font-semibold tracking-tight">
          {interactive ? (
            <Link href={`/recipes/${recipe.id}`} className="hover:underline" draggable={false}>
              {recipe.title}
            </Link>
          ) : (
            recipe.title
          )}
        </h2>
        <p className="truncate text-sm text-muted-foreground">{meta}</p>
      </div>
    </>
  );
}

function Stamp({
  kind,
  label,
  strength,
  className,
}: {
  kind: "cook-soon" | "not-now";
  label: string;
  strength: MotionValue<number>;
  className: string;
}) {
  const scale = useTransform(strength, [0, 1], [0.8, 1]);

  return (
    <motion.span
      aria-hidden="true"
      data-testid={`stamp-${kind}`}
      style={{ opacity: strength, scale }}
      className={cn(
        "pointer-events-none absolute top-16 z-10 rounded-xl border-[3px] bg-card px-3 py-1 font-heading text-2xl font-semibold tracking-tight uppercase shadow-card",
        className,
      )}
    >
      {label}
    </motion.span>
  );
}

/**
 * One card of the stack. The deck keys it by Recipe id and keeps it mounted
 * when it moves from "under" to "top", so its image does not load twice.
 */
export function StackCard({
  recipe,
  position,
  match,
  locked,
  progress,
  handleRef,
  enterFrom,
  onRelease,
}: {
  recipe: DeckCard;
  position: "top" | "under";
  match: boolean;
  /** An answer is in flight: no drag. */
  locked: boolean;
  /** 0 at rest, 1 when the top card is gone; the deck shares it with the under card. */
  progress: MotionValue<number>;
  handleRef: React.Ref<TopCardHandle>;
  /** Undo brings a card back: it slides in from this side. */
  enterFrom?: SwipeDirection;
  onRelease: (direction: SwipeDirection) => void;
}) {
  const { t } = useTranslation("picks");
  const isTop = position === "top";
  const reduceMotion = useReducedMotion() ?? false;
  const [playing, setPlaying] = useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(1);
  const rotate = useTransform(
    x,
    [-200, 0, 200],
    reduceMotion ? [0, 0, 0] : [-MAX_TILT_DEGREES, 0, MAX_TILT_DEGREES],
  );
  const cookSoonStrength = useTransform(x, [20, STAMP_FULL_AT], [0, 1]);
  const notNowStrength = useTransform(x, [-20, -STAMP_FULL_AT], [0, 1]);
  const underScale = useTransform(progress, [0, 1], reduceMotion ? [1, 1] : [0.95, 1]);
  const underY = useTransform(progress, [0, 1], reduceMotion ? [0, 0] : [12, 0]);
  // A drag that ends on the title link or the play button is not a tap.
  const dragged = useRef(false);

  useMotionValueEvent(x, "change", (value) => {
    if (isTop) progress.set(Math.min(1, Math.abs(value) / SWIPE_DISTANCE));
  });

  // The card that just moved up starts a new drag; the one under it starts small.
  useLayoutEffect(() => {
    if (isTop) progress.set(0);
  }, [isTop, progress]);

  // Only the side at mount counts; a later prop change does not move the card.
  const enterSide = useRef(enterFrom);
  useLayoutEffect(() => {
    const side = enterSide.current;
    if (!side) return;
    enterSide.current = undefined;

    if (reduceMotion) {
      opacity.set(0);
      void animate(opacity, 1, FADE);
      return;
    }
    x.set((side === "right" ? 1 : -1) * (window.innerWidth + 200));
    void animate(x, 0, SPRING_BACK);
  }, [opacity, reduceMotion, x]);

  useImperativeHandle(
    isTop ? handleRef : undefined,
    () => ({
      flyOut: async (direction) => {
        if (reduceMotion) {
          await animate(opacity, 0, FADE);
          return;
        }
        const width = typeof window === "undefined" ? 800 : window.innerWidth;
        const sign = direction === "right" ? 1 : -1;
        await Promise.all([
          animate(x, sign * (width + 200), FLY_OUT),
          animate(y, y.get() + 40, FLY_OUT),
        ]);
      },
      springBack: async () => {
        const options = reduceMotion ? FADE : SPRING_BACK;
        await Promise.all([
          animate(x, 0, options),
          animate(y, 0, options),
          animate(opacity, 1, FADE),
        ]);
      },
    }),
    [opacity, reduceMotion, x, y],
  );

  const canDrag = isTop && !locked && !match && !playing;

  return (
    <motion.article
      aria-hidden={isTop ? undefined : true}
      inert={!isTop}
      data-testid={isTop ? "quick-pick-card" : "quick-pick-next-card"}
      data-recipe-id={recipe.id}
      drag={canDrag ? "x" : false}
      dragMomentum={false}
      onPointerDownCapture={() => {
        dragged.current = false;
      }}
      onClickCapture={(event) => {
        if (dragged.current) {
          event.preventDefault();
          event.stopPropagation();
          dragged.current = false;
        }
      }}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDrag={(_event, info: PanInfo) => {
        y.set(info.offset.y * VERTICAL_GIVE);
      }}
      onDragEnd={(_event, info: PanInfo) => {
        const direction = releaseDirection(x.get(), info.velocity.x);

        if (direction) {
          onRelease(direction);
        } else {
          void Promise.all([
            animate(x, 0, reduceMotion ? FADE : SPRING_BACK),
            animate(y, 0, reduceMotion ? FADE : SPRING_BACK),
          ]);
        }
      }}
      style={
        isTop
          ? { x, y, rotate, opacity, zIndex: 2, transformOrigin: "50% 100%" }
          : { scale: underScale, y: underY, zIndex: 1, transformOrigin: "50% 100%" }
      }
      className={cn(
        "absolute inset-x-0 top-0 bottom-3 flex flex-col overflow-hidden rounded-3xl bg-card ring-1 ring-black/5 select-none",
        isTop ? "shadow-raised" : "shadow-card",
        canDrag && "cursor-grab active:cursor-grabbing",
      )}
    >
      {isTop ? (
        <>
          <Stamp
            kind="cook-soon"
            label={t("cookSoon")}
            strength={cookSoonStrength}
            className="left-5 -rotate-12 border-primary text-primary"
          />
          <Stamp
            kind="not-now"
            label={t("notNow")}
            strength={notNowStrength}
            className="right-5 rotate-12 border-foreground/70 text-foreground/80"
          />
        </>
      ) : null}
      <CardFace
        recipe={recipe}
        match={match}
        playing={playing}
        onPlayingChange={setPlaying}
        interactive={isTop}
      />
    </motion.article>
  );
}
