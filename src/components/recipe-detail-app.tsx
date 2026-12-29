"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  BookmarkIcon,
  CheckIcon,
  ChefHatIcon,
  ClockIcon,
  ExternalLinkIcon,
  FilmIcon,
  FlameIcon,
  FolderIcon,
  GaugeIcon,
  HeartIcon,
  PencilIcon,
  ScanTextIcon,
  SparklesIcon,
  ThumbsDownIcon,
  TimerIcon,
  Undo2Icon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  CaptureRecipeSourceDocument,
  ConfirmCookingDocument,
  CheckInstagramPlaybackDocument,
  FetchRecipeVideoDocument,
  ReadRecipeVideoDocument,
  type RecipeDetailQuery,
  type RecipeJudgmentInput,
  RecipeDetailDocument,
  UndoCookingDocument,
} from "@/graphql/generated/graphql";
import { videoReadDecision } from "@/extraction/video-read-rule";
import type { EstimableField } from "@/recipes/recipe-estimates";
import { sourcePlatform } from "@/recipes/source-platform";
import { firstSourcePlayback, watchOnInstagramOnly } from "@/sources/instagram-embed";
import { useEnumLabel } from "@/i18n/enum-labels";
import { formatDate, useUiLanguage } from "@/i18n/format";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";
import { cn } from "@/lib/utils";

import { PENDING_CAPTURES_QUERY_KEY } from "./capture-drafts-data";
import {
  RECIPE_LIBRARY_QUERY_KEY,
  useMe,
  useRecipeTranslation,
  useSetRecipeJudgment,
  useTranslateRecipe,
} from "./app-data";
import { useSetRecipeFolders } from "./folders/folder-data";
import { FoldersSheet } from "./folders/folders-sheet";
import { libraryHref } from "./library/library-state";
import { CookSoonPanel } from "./cook-soon";
import { PlanRecipeButton } from "./meal-plan";
import { cookedAgoLabel } from "./recipe-card";
import { rememberShownRecipe } from "./recipe-edit-return";
import { formatMinutes, heroImageUrl, isEstimated } from "./recipe-content-model";
import { InstagramPlayButton, InstagramPlayer, InstagramWatchLink } from "./instagram-player";
import { StoredVideoPlayer } from "./stored-video-player";
import { useVideoFrameImage } from "./video-frame-image";
import { IngredientList } from "./recipe-detail/ingredient-list";
import { TranslationBar, translatedText } from "./recipe-detail/translation-bar";
import { useWakeLock } from "./recipe-detail/use-wake-lock";
import { RecipeImage } from "./recipe-image";
import { BackLink, BELOW_BAR } from "./page-layout";
import {
  openSourceLabel,
  recipeFromLabel,
  seenOnLabel,
  sourceLabel,
  sourcePageLabel,
} from "./source-attribution";

type DetailRecipe = RecipeDetailQuery["recipe"];

const GLASS_BUTTON =
  "flex size-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-colors hover:bg-black/55 focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:outline-none";

/** The same buttons in the sticky bar, on the page color. */
const BAR_BUTTON =
  "flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** True when the element left the screen at the top. */
function useScrolledPast(element: HTMLElement | null): boolean {
  const [past, setPast] = useState(false);

  useEffect(() => {
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) =>
      setPast(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return past;
}

function statusLabel(recipe: DetailRecipe, t: TFunction<"recipe">): string | null {
  if (recipe.judgment === "discarded") return t("status.discarded");
  if (recipe.judgment === "favorite") return t("status.favorite");
  if (recipe.inTryQueue) return t("status.inTryQueue");
  if (recipe.cookingCount) return t("status.cooked", { times: recipe.cookingCount });
  return null;
}

function Description({ text }: { text: string }) {
  const { t } = useTranslation("recipe");
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 180;

  return (
    <div className="flex max-w-prose flex-col items-start gap-1">
      <p
        className={cn(
          "text-[15px] leading-6 text-muted-foreground",
          long && !expanded && "line-clamp-3",
        )}
      >
        {text}
      </p>
      {long ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="min-h-9 text-sm font-semibold text-primary"
        >
          {expanded ? t("description.less") : t("description.more")}
        </button>
      ) : null}
    </div>
  );
}

function MetaRow({ recipe }: { recipe: DetailRecipe }) {
  const { t } = useTranslation("recipe");
  const language = useUiLanguage();
  const enumLabel = useEnumLabel();
  const cells = (
    [
      {
        icon: ClockIcon,
        label: t("meta.total"),
        field: "totalTimeMinutes",
        value: formatMinutes(recipe.totalTimeMinutes, language),
      },
      {
        icon: TimerIcon,
        label: t("meta.prep"),
        field: "prepTimeMinutes",
        value: formatMinutes(recipe.prepTimeMinutes, language),
      },
      {
        icon: FlameIcon,
        label: t("meta.cook"),
        field: "cookTimeMinutes",
        value: formatMinutes(recipe.cookTimeMinutes, language),
      },
      {
        icon: UsersIcon,
        label: t("meta.serves"),
        field: recipe.servings ? "servings" : null,
        value: recipe.servings ? String(recipe.servings) : recipe.yieldText,
      },
      {
        icon: GaugeIcon,
        label: t("meta.difficulty"),
        field: "difficulty",
        value: recipe.difficulty ? enumLabel("difficulty", recipe.difficulty) : null,
      },
    ] satisfies {
      icon: typeof ClockIcon;
      label: string;
      field: EstimableField | null;
      value: string | null | undefined;
    }[]
  )
    .filter((cell) => cell.value)
    .map((cell) => ({
      ...cell,
      estimated: cell.field ? isEstimated(recipe, cell.field) : false,
    }));

  if (cells.length === 0) {
    return null;
  }

  // One or two values do not fill a full-width row: the card then hugs its
  // content, and each cell puts the icon beside the value.
  const compact = cells.length <= 2;

  return (
    <div className="@container flex flex-col gap-1.5">
    <dl
      className={cn(
        "rounded-2xl bg-card py-3 shadow-card",
        compact
          ? "flex w-fit max-w-full self-start divide-x"
          : "grid grid-flow-col auto-cols-fr gap-y-3 divide-x",
        cells.length === 5 && "@max-[24rem]:grid-flow-row @max-[24rem]:grid-cols-6 @max-[24rem]:divide-x-0 @max-[24rem]:[&>*]:col-span-2 @max-[24rem]:[&>*:nth-child(n+4)]:col-span-3",
        cells.length === 4 && "@max-[20rem]:grid-flow-row @max-[20rem]:grid-cols-2 @max-[20rem]:divide-x-0",
      )}
      data-testid="recipe-meta"
    >
      {cells.map(({ icon: Icon, label, value, estimated }) => (
        <div
          key={label}
          className={cn(
            "min-w-0",
            compact
              ? "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 px-4 text-left"
              : "flex flex-col items-center gap-1 px-1 text-center",
          )}
        >
          <Icon
            aria-hidden="true"
            className={cn("size-[18px] text-primary", compact && "row-span-2 size-5")}
          />
          <dd
            className="max-w-full text-sm font-semibold [overflow-wrap:anywhere] sm:text-base"
            data-estimated={estimated || undefined}
            title={estimated ? t("meta.estimatedTitle") : undefined}
          >
            {estimated ? (
              <>
                <span aria-hidden="true">~{value}</span>
                <span className="sr-only">{t("meta.estimatedValue", { value })}</span>
              </>
            ) : (
              value
            )}
          </dd>
          <dt className="text-[11px] text-muted-foreground uppercase tracking-wide">{label}</dt>
        </div>
      ))}
    </dl>
      {cells.some((cell) => cell.estimated) ? (
        <p className="px-1 text-xs text-muted-foreground" data-testid="estimate-note">
          {t("meta.estimateNote")}
        </p>
      ) : null}
    </div>
  );
}

function JudgmentControls({
  recipe,
  onJudged,
}: {
  recipe: DetailRecipe;
  onJudged?: () => void;
}) {
  const { t } = useTranslation("recipe");
  const { errorMessage } = useServerMessage();
  const setJudgment = useSetRecipeJudgment();
  const options: {
    value: RecipeJudgmentInput;
    current: DetailRecipe["judgment"];
    label: string;
    icon: typeof HeartIcon;
  }[] = [
    { value: "FAVORITE", current: "favorite", label: t("judgment.favorite"), icon: HeartIcon },
    { value: "NEUTRAL", current: "neutral", label: t("judgment.keep"), icon: BookmarkIcon },
    { value: "DISCARDED", current: "discarded", label: t("judgment.discard"), icon: ThumbsDownIcon },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={t("judgment.group")} className="grid grid-cols-3 gap-1 rounded-2xl bg-secondary p-1">
        {options.map(({ value, current, label, icon: Icon }) => {
          const selected = recipe.judgment === current;

          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              disabled={setJudgment.isPending}
              onClick={() =>
                setJudgment.mutate(
                  { recipeId: recipe.id, judgment: value },
                  { onSuccess: () => onJudged?.() },
                )
              }
              className={cn(
                "flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-secondary-foreground transition-colors hover:bg-card/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60",
                selected &&
                  (current === "discarded"
                    ? "bg-card text-destructive shadow-card"
                    : current === "favorite"
                      ? "bg-card text-primary shadow-card"
                      : "bg-card text-foreground shadow-card"),
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn("size-[18px]", selected && current === "favorite" && "fill-current")}
              />
              {label}
            </button>
          );
        })}
      </div>
      {setJudgment.error ? (
        <p className="text-sm text-destructive" role="alert">
          {errorMessage(setJudgment.error)}
        </p>
      ) : null}
    </div>
  );
}

function StepList({
  steps,
  large,
}: {
  steps: NonNullable<DetailRecipe["steps"]>;
  large: boolean;
}) {
  const { t } = useTranslation("recipe");

  return (
    <ol className={cn("flex flex-col", large ? "gap-8" : "gap-6")} data-testid="recipe-steps">
      {steps.map((step, index) => {
        const number = index + 1;

        return (
          <Fragment key={step.id ?? index}>
            {step.heading && step.heading !== steps[index - 1]?.heading ? (
              <li className="-mb-2 pt-2 text-base font-semibold text-primary">
                {step.heading}
              </li>
            ) : null}
            <li className="flex gap-4">
              <span
                aria-hidden="true"
                className={cn(
                  "flex shrink-0 items-center justify-center rounded-full bg-primary font-heading font-semibold text-primary-foreground",
                  large ? "size-10 text-lg" : "size-8 text-[15px]",
                )}
              >
                {number}
              </span>
              <p
                className={cn(
                  "min-w-0 pt-0.5 whitespace-pre-line [overflow-wrap:anywhere]",
                  large ? "text-xl leading-9" : "text-[17px] leading-7",
                )}
              >
                <span className="sr-only">{t("steps.stepNumber", { number })}</span>
                {step.text}
              </p>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

/** Scroll to a section without a history entry, so Back still leaves the Recipe. */
function jumpTo(event: React.MouseEvent<HTMLAnchorElement>) {
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

function CookBar({ recipe, hasSteps, hasIngredients }: { recipe: DetailRecipe; hasSteps: boolean; hasIngredients: boolean }) {
  const { t } = useTranslation("recipe");
  const language = useUiLanguage();
  const { errorMessage } = useServerMessage();
  const queryClient = useQueryClient();
  const [askJudgment, setAskJudgment] = useState(false);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["recipe", recipe.id] }),
      queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
    ]);
  const undoCooking = useMutation({
    mutationFn: (undoToken: string) =>
      graphqlClient.request({
        document: UndoCookingDocument,
        variables: { recipeId: recipe.id, undoToken },
      }),
    onSuccess: async () => {
      setAskJudgment(false);
      confirmCooking.reset();
      await refresh();
    },
  });
  const confirmCooking = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: ConfirmCookingDocument,
        variables: {
          recipeId: recipe.id,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
    onMutate: () => undoCooking.reset(),
    onSuccess: async () => {
      setAskJudgment(true);
      await refresh();
    },
  });
  const confirmed = confirmCooking.data?.confirmCooking;
  const showLinks = (hasSteps || hasIngredients) && !undoCooking.isSuccess;
  const error = confirmCooking.error ?? undoCooking.error;

  return (
    // Phones: a bar fixed to the bottom, in reach while cooking. Desktop: a
    // card after the instructions, so it never covers the Recipe's meta row.
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/92 pb-safe shadow-bar backdrop-blur-xl lg:static lg:mt-10 lg:rounded-2xl lg:border lg:bg-card lg:pb-0 lg:shadow-card lg:backdrop-blur-none">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3">
        {askJudgment ? (
          <div className="flex flex-col gap-2" aria-labelledby="cooking-judgment-title">
            <div className="flex items-center justify-between gap-2">
              <p id="cooking-judgment-title" className="font-semibold">
                {t("cookBar.judgmentQuestion")}
              </p>
              <Button variant="ghost" size="touch" onClick={() => setAskJudgment(false)}>
                {t("cookBar.notNow")}
              </Button>
            </div>
            <JudgmentControls recipe={recipe} onJudged={() => setAskJudgment(false)} />
          </div>
        ) : null}
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {errorMessage(error)}
          </p>
        ) : null}
        {confirmed ? (
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
              <CheckIcon aria-hidden="true" className="size-6" />
            </span>
            <p className="flex-1 text-[15px] font-semibold" role="status">
              {t("cookBar.recorded")}
            </p>
            <Button
              variant="outline"
              size="xl"
              disabled={undoCooking.isPending}
              onClick={() => undoCooking.mutate(confirmed.undoToken)}
            >
              {undoCooking.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Undo2Icon data-icon="inline-start" aria-hidden="true" />
              )}
              {t("actions.undo", { ns: "common" })}
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 sm:gap-3">
            {undoCooking.isSuccess ? (
              <p className="flex-1 text-sm text-muted-foreground" role="status">
                {t("cookBar.undone")}
              </p>
            ) : recipe.lastCookedOn ? (
              <p className="hidden flex-1 text-sm text-muted-foreground sm:block">
                {cookedAgoLabel(recipe.lastCookedOn, language)}
              </p>
            ) : null}
            {showLinks && hasIngredients ? (
              <a
                href="#ingredients-title"
                onClick={jumpTo}
                className={cn(buttonVariants({ variant: "secondary", size: "touch" }), "h-14 flex-1 rounded-2xl px-1.5 max-[360px]:text-xs lg:hidden")}
              >
                {t("ingredients.title")}
              </a>
            ) : null}
            {showLinks && hasSteps ? (
              <a
                href="#steps-title"
                onClick={jumpTo}
                className={cn(buttonVariants({ size: "touch" }), "h-14 flex-1 rounded-2xl px-1.5 max-[360px]:text-xs lg:hidden")}
              >
                {t("cookBar.steps")}
              </a>
            ) : null}
            <Button
              size="xl"
              className={cn(
                "h-14 flex-1 rounded-2xl text-base sm:flex-none sm:px-8",
                showLinks && "max-[360px]:text-xs max-lg:flex-[1.4] max-lg:border-border max-lg:bg-card max-lg:px-2 max-lg:text-sm max-lg:whitespace-normal max-lg:text-foreground",
              )}
              disabled={confirmCooking.isPending || undoCooking.isPending}
              onClick={() => confirmCooking.mutate()}
            >
              {confirmCooking.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <ChefHatIcon data-icon="inline-start" aria-hidden="true" className={cn(showLinks && "max-sm:hidden")} />
              )}
              {t("cookBar.confirm")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A Recipe from an Instagram post without a Stored video: "Get video"
 * keeps the post's video file, so Foodorio's own player plays it. For a
 * post whose embed has no video file, the server asks the video download
 * service; that takes up to a minute.
 */
function GetVideoPanel({
  pending,
  error,
  onGet,
}: {
  pending: boolean;
  error: string | null;
  onGet: () => void;
}) {
  const { t } = useTranslation("recipe");

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-secondary p-4 sm:flex-row sm:items-center sm:justify-between"
      aria-labelledby="get-video-title"
      data-testid="get-video"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="get-video-title" className="font-semibold">
          {t("getVideo.title")}
        </h2>
        <p className="text-sm text-muted-foreground" role={pending ? "status" : undefined}>
          {pending ? t("getVideo.pending") : t("getVideo.text")}
        </p>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <Button
        variant="outline"
        size="touch"
        className="shrink-0 bg-card"
        disabled={pending}
        onClick={onGet}
      >
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <FilmIcon data-icon="inline-start" aria-hidden="true" />
        )}
        {error ? t("actions.retry", { ns: "common" }) : t("getVideo.action")}
      </Button>
    </section>
  );
}

/**
 * A Recipe with a Stored video and no ingredients or no steps: "Read from
 * video" reads them from the video into a Capture draft for review. The
 * Recipe changes only when the member confirms that draft.
 */
function ReadFromVideoPanel({
  pending,
  error,
  onRead,
}: {
  pending: boolean;
  error: string | null;
  onRead: () => void;
}) {
  const { t } = useTranslation("recipe");

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-secondary p-4 sm:flex-row sm:items-center sm:justify-between"
      aria-labelledby="read-video-title"
      data-testid="read-from-video"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="read-video-title" className="font-semibold">
          {t("readVideo.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("readVideo.text")}
        </p>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <Button
        variant="outline"
        size="touch"
        className="shrink-0 bg-card"
        disabled={pending}
        onClick={onRead}
      >
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <ScanTextIcon data-icon="inline-start" aria-hidden="true" />
        )}
        {t("readVideo.action")}
      </Button>
    </section>
  );
}

/** Recipes whose playback was checked in this page session: one check each. */
const checkedPlayback = new Set<number>();

/**
 * A Recipe saved before Foodorio knew whether its Instagram post plays in
 * Instagram's embed: ask the server once to read the embed page. A failure
 * leaves it unknown, and the player works as before.
 */
function useInstagramPlaybackCheck(recipeId: number, needed: boolean) {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: () =>
      graphqlClient.request({ document: CheckInstagramPlaybackDocument, variables: { recipeId } }),
    onSuccess: async ({ checkInstagramPlayback: checked }) => {
      const known = [checked.source, ...(checked.alsoSeenOn ?? [])].some(
        (item) => item?.instagramPlayback,
      );
      if (known) {
        await queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] });
      }
    },
  });

  useEffect(() => {
    if (!needed || checkedPlayback.has(recipeId)) return;
    checkedPlayback.add(recipeId);
    mutate();
  }, [needed, recipeId, mutate]);
}

/**
 * A Recipe saved before translation was automatic has no translation, and
 * often no known language: opening it starts the translation, so no member
 * has to ask. A Recipe that is already in the member's language only gets
 * its language stored. After a failure the button is there.
 */
function useAutomaticTranslation(recipeId: number, needed: boolean, start: () => void) {
  // Once per visit: a failure waits for the button or the next visit.
  const startedFor = useRef<number | null>(null);

  useEffect(() => {
    if (!needed || startedFor.current === recipeId) return;
    startedFor.current = recipeId;
    start();
  }, [needed, recipeId, start]);
}

export function RecipeDetailApp({
  recipeId,
  videoDownloader = false,
  videoReader = false,
}: {
  recipeId: number;
  /**
   * The video download service is configured: "Get video" is offered for a
   * post whose embed has no video file ("linkOnly") too.
   */
  videoDownloader?: boolean;
  /** Reading a Recipe from its Stored video is set up (Gemini key). */
  videoReader?: boolean;
}) {
  const { t } = useTranslation("recipe");
  const language = useUiLanguage();
  const enumLabel = useEnumLabel();
  const { errorMessage } = useServerMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [cookMode, setCookMode] = useState(false);
  const [playing, setPlaying] = useState(false);
  const { supported: wakeLockSupported } = useWakeLock(cookMode);
  const setJudgment = useSetRecipeJudgment();
  const [foldersOpen, setFoldersOpen] = useState(false);
  const setFolders = useSetRecipeFolders(recipeId);
  const { data: me } = useMe();
  // Translation: the stored translation into the member's language shows
  // by default; "Show original" switches back for this visit.
  const { data: translationState } = useRecipeTranslation(recipeId);
  const translate = useTranslateRecipe(recipeId);
  const [showOriginal, setShowOriginal] = useState(false);
  const [translationAsked, setTranslationAsked] = useState(false);
  const needsTranslation = Boolean(translationState?.canTranslate && !translationState.translating);
  useAutomaticTranslation(recipeId, needsTranslation, translate.mutate);
  const [heroButtons, setHeroButtons] = useState<HTMLElement | null>(null);
  const showBar = useScrolledPast(heroButtons);
  const { data, error, isPending } = useQuery({
    queryKey: ["recipe", recipeId],
    queryFn: () =>
      graphqlClient.request({
        document: RecipeDetailDocument,
        variables: { id: recipeId },
      }),
  });
  // The Recipe's Source first, then a Discovery Source ("Seen on Instagram").
  // A Stored video plays in Foodorio's own player; otherwise Instagram's embed.
  const playback = data?.recipe.source
    ? firstSourcePlayback([
        data.recipe.source,
        ...(data.recipe.alsoSeenOn ?? []).filter((item) => item.url),
      ])
    : null;
  useInstagramPlaybackCheck(
    recipeId,
    Boolean(playback && !playback.videoUrl && !playback.instagramPlayback),
  );
  const parseSource = useMutation({
    mutationFn: () =>
      graphqlClient.request({
        document: CaptureRecipeSourceDocument,
        variables: { recipeId },
      }),
    onSuccess: async ({ captureRecipeSource }) => {
      await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
      router.push(`/captures/${captureRecipeSource.draftId}`);
    },
  });

  // "Read from video": a Capture draft read from the Stored video.
  const readVideo = useMutation({
    mutationFn: () =>
      graphqlClient.request({ document: ReadRecipeVideoDocument, variables: { recipeId } }),
    onSuccess: async ({ readRecipeVideo }) => {
      await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
      router.push(`/captures/${readRecipeVideo.draftId}`);
    },
  });

  // "Get video": keep the Instagram post's video file for a Recipe saved
  // before Foodorio kept videos.
  const getVideo = useMutation({
    mutationFn: () =>
      graphqlClient.request({ document: FetchRecipeVideoDocument, variables: { recipeId } }),
    onSuccess: async () => {
      setPlaying(false);
      await queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] });
    },
  });

  // "Use this frame as Recipe image": crop, upload, then the hero shows it.
  const frameImage = useVideoFrameImage({
    uploadUrl: `/recipes/${recipeId}/image`,
    onUploaded: async () => {
      setPlaying(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipe", recipeId] }),
        queryClient.invalidateQueries({ queryKey: RECIPE_LIBRARY_QUERY_KEY }),
      ]);
    },
  });

  useEffect(() => rememberShownRecipe(recipeId), [recipeId]);

  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/library");
  };

  if (isPending) {
    return (
      <main aria-busy="true" className="flex flex-1 flex-col">
        <div className="aspect-[4/3] w-full animate-pulse bg-muted lg:aspect-[21/9]" />
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-6">
          <div className="h-8 w-3/4 animate-pulse rounded-lg bg-muted" />
          <div className="h-4 w-1/3 animate-pulse rounded-lg bg-muted" />
        </div>
      </main>
    );
  }

  const source = data?.recipe.source;

  if (error || !data || !source) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-10">
        <BackLink href="/library">{t("unavailable.back")}</BackLink>
        <h1 className="font-heading text-3xl font-semibold">{t("unavailable.title")}</h1>
        <p className="text-muted-foreground">
          {errorMessage(error) ?? t("unavailable.text")}
        </p>
      </main>
    );
  }

  const translation =
    translationState?.translation && !translationState.stale && !showOriginal
      ? translationState.translation
      : null;
  // The text the member reads: the translation, or the original.
  const text = translation ? translatedText(data.recipe, translation) : data.recipe;
  const { recipe } = data;
  const platform = sourcePlatform(source.normalizedUrl, recipe.publisher, source.kind);
  const platformLabel = enumLabel("sourcePlatform", platform.value, platform.label);
  const sourceUrl = source.url ?? null;
  const discoverySources = (recipe.alsoSeenOn ?? []).filter((item) => item.url);
  const attribution = [
    discoverySources.length > 0
      ? recipeFromLabel(source, language)
      : source.kind === "photo" && recipe.publisher
        ? recipe.publisher
        : platformLabel,
    recipe.creatorName && !recipe.creatorName.includes(platform.label)
      ? recipe.creatorName
      : null,
    sourcePageLabel(source, language),
  ]
    .filter(Boolean)
    .join(" · ");
  const memberName = me?.meProductAccess?.user?.membership?.displayName ?? undefined;
  const image = heroImageUrl(recipe);
  const status = statusLabel(recipe, t);
  const ingredients = text.ingredients ?? [];
  const steps = text.steps ?? [];
  const isFavorite = recipe.judgment === "favorite";
  const classification = (
    [
      { field: "course", label: recipe.course ? enumLabel("course", recipe.course) : null },
      { field: "cuisine", label: recipe.cuisine ? enumLabel("cuisine", recipe.cuisine) : null },
      { field: "occasion", label: recipe.occasion ? enumLabel("occasion", recipe.occasion) : null },
    ] satisfies { field: EstimableField; label: string | null }[]
  ).flatMap(({ field, label }) =>
    label ? [{ label, estimated: isEstimated(recipe, field) }] : [],
  );
  const dietsEstimated = isEstimated(recipe, "diets");
  const folders = recipe.folders ?? [];
  const openOriginalLabel = openSourceLabel(source, language);
  const embed = playback?.embed ?? null;
  // Instagram's embed has no video for this post: link to Instagram instead.
  const watchOnly = watchOnInstagramOnly(playback);
  const showPlayer = Boolean(embed && playing && !watchOnly);
  const storedVideoSource = [source, ...discoverySources].find((item) => item.videoUrl) ?? null;
  const canReadVideo = videoReadDecision({
    configured: videoReader,
    video: storedVideoSource,
    content: { ingredients, steps },
    readAt: storedVideoSource?.videoReadAt ? String(storedVideoSource.videoReadAt) : null,
  }).read;

  // Back stands apart; these sit at the right, over the photo and in the bar.
  const headerActions = (buttonClass: string, favoriteClass: string) => (
    <div className="flex shrink-0 items-center gap-2">
      {recipe.judgment !== "discarded" ? (
        <button
          type="button"
          aria-pressed={isFavorite}
          aria-label={isFavorite ? t("header.removeFavorite") : t("header.addFavorite")}
          disabled={setJudgment.isPending}
          onClick={() =>
            setJudgment.mutate({
              recipeId: recipe.id,
              judgment: isFavorite ? "NEUTRAL" : "FAVORITE",
            })
          }
          className={cn(buttonClass, isFavorite && favoriteClass)}
        >
          <HeartIcon aria-hidden="true" className={cn("size-5", isFavorite && "fill-current")} />
        </button>
      ) : null}
      <button
        type="button"
        aria-label={
          folders.length > 0 ? t("header.foldersIn", { count: folders.length }) : t("header.folders")
        }
        aria-haspopup="dialog"
        onClick={() => setFoldersOpen(true)}
        className={buttonClass}
      >
        <FolderIcon aria-hidden="true" className={cn("size-5", folders.length > 0 && "fill-current")} />
      </button>
      <Link href={`/recipes/${recipe.id}/edit`} aria-label={t("header.edit")} className={buttonClass}>
        <PencilIcon aria-hidden="true" className="size-5" />
      </Link>
    </div>
  );

  return (
    <main className={cn("flex flex-1 flex-col pb-40 lg:pb-0", cookMode && "cook-mode")}>
      {/* Takes no height, so the photo stays at the top edge of the screen. */}
      <div className="sticky top-0 z-30 h-0">
        {showBar ? (
          <div
            className="animate-in border-b border-border/60 bg-background/90 pt-safe backdrop-blur-xl duration-150 fade-in-0"
            data-testid="recipe-bar"
          >
            <div className="mx-auto flex h-12 max-w-5xl items-center gap-1 px-2 sm:px-4 lg:px-2">
              <button type="button" onClick={goBack} aria-label={t("actions.back", { ns: "common" })} className={BAR_BUTTON}>
                <ArrowLeftIcon aria-hidden="true" className="size-5" />
              </button>
              <p aria-hidden="true" className="min-w-0 flex-1 truncate font-heading text-base font-semibold">
                {text.title}
              </p>
              {headerActions(BAR_BUTTON, "text-primary")}
            </div>
          </div>
        ) : null}
      </div>
      <div className="relative lg:px-10">
        {embed && showPlayer ? (
          // The player takes the hero's place; the content sheet still
          // overlaps its bottom edge by 24px, hence the bottom padding.
          <div className="bg-muted px-4 pt-[calc(max(0.75rem,env(safe-area-inset-top))+3.5rem)] pb-9 lg:mx-auto lg:mt-6 lg:max-w-5xl lg:rounded-3xl lg:pb-6">
            {playback?.videoUrl ? (
              <StoredVideoPlayer
                src={playback.videoUrl}
                poster={image}
                title={recipe.title}
                postUrl={embed.postUrl}
                onClose={() => setPlaying(false)}
                onFrame={frameImage.onFrame}
                className="mx-auto w-full max-w-[420px]"
              />
            ) : (
              <InstagramPlayer
                embed={embed}
                title={recipe.title}
                onClose={() => setPlaying(false)}
                className="mx-auto w-full max-w-[420px]"
              />
            )}
          </div>
        ) : (
          <>
            <RecipeImage
              src={image}
              alt={recipe.image?.alt ?? recipe.title}
              seed={recipe.id}
              title={recipe.title}
              hint={recipe.course}
              priority
              sizes="100vw"
              className={cn(
                "w-full lg:mx-auto lg:mt-6 lg:max-w-5xl lg:rounded-3xl",
                image ? "aspect-[4/3] sm:aspect-[16/9] lg:aspect-[21/9]" : "aspect-[5/2] lg:aspect-[21/6]",
              )}
            />
            {embed ? (
              // Centered in the part of the photo the content sheet leaves visible.
              <div className="absolute inset-x-0 top-0 bottom-6 flex items-center justify-center lg:bottom-0">
                {watchOnly ? (
                  <InstagramWatchLink embed={embed} />
                ) : (
                  <InstagramPlayButton
                    embed={embed}
                    stored={Boolean(playback?.videoUrl)}
                    onPlay={() => setPlaying(true)}
                  />
                )}
              </div>
            ) : null}
          </>
        )}
        {showPlayer ? null : (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent lg:hidden" />
        )}
        <div ref={setHeroButtons} className="absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:inset-x-10 lg:mx-auto lg:mt-6 lg:max-w-5xl lg:px-4">
          <button type="button" onClick={goBack} aria-label={t("actions.back", { ns: "common" })} className={GLASS_BUTTON}>
            <ArrowLeftIcon aria-hidden="true" className="size-5" />
          </button>
          {headerActions(GLASS_BUTTON, "bg-card text-primary hover:bg-card")}
        </div>
      </div>

      <div className="relative -mt-6 rounded-t-3xl bg-background lg:mt-0 lg:rounded-none">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6 lg:px-4 lg:pt-8">
          {watchOnly ? (
            <p className="-mt-2 text-sm text-muted-foreground" data-testid="instagram-watch-note">
              {t("header.instagramWatchNote")}
            </p>
          ) : null}
          <header className="flex flex-col gap-3 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {sourceUrl ? (
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-8 items-center gap-1 font-medium text-primary hover:underline"
                >
                  {attribution}
                  <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
                </a>
              ) : (
                <span className="flex min-h-8 items-center font-medium text-primary">
                  {attribution}
                </span>
              )}
              {discoverySources.map((discovery) => (
                <a
                  key={discovery.id}
                  href={discovery.url ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="seen-on"
                  className="flex min-h-8 items-center gap-1 text-muted-foreground hover:underline"
                >
                  {seenOnLabel(discovery, language)}
                  <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
                </a>
              ))}
              {status ? (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    recipe.judgment === "discarded"
                      ? "bg-muted text-muted-foreground"
                      : recipe.judgment === "favorite"
                        ? "bg-primary/12 text-primary"
                        : "bg-accent text-accent-foreground",
                  )}
                >
                  {status}
                </span>
              ) : null}
            </div>
            <h1 className="font-heading text-[30px] leading-9 font-semibold tracking-tight sm:text-4xl lg:text-5xl lg:leading-tight">
              {text.title}
            </h1>
            {text.description ? <Description text={text.description} /> : null}
            <TranslationBar
              state={translationState}
              showOriginal={showOriginal}
              onShowOriginal={setShowOriginal}
              onTranslate={() => {
                setTranslationAsked(true);
                translate.mutate(undefined, { onSuccess: () => setShowOriginal(false) });
              }}
              pending={translate.isPending}
              automatic={!translationAsked && !translate.isError}
              error={translate.error}
            />
            {classification.length + (recipe.diets ?? []).length + (recipe.tags ?? []).length > 0 ? (
              // `relative` keeps the hidden "suggested" texts inside this scrolling
              // row; without it they widen the page.
              <div className="scrollbar-none relative -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
                {classification.map(({ label, estimated }) => (
                  <span
                    key={label}
                    title={estimated ? t("chips.suggestedTitle") : undefined}
                    className={cn(
                      "flex h-7 shrink-0 items-center rounded-full bg-primary/10 px-2.5 text-xs font-semibold text-primary",
                      estimated && "border border-dashed border-primary/40",
                    )}
                  >
                    {label}
                    {estimated ? <span className="sr-only">{t("chips.estimatedSuffix")}</span> : null}
                  </span>
                ))}
                {(recipe.diets ?? []).map((diet) => (
                  <span
                    key={diet}
                    title={dietsEstimated ? t("chips.suggestedTitle") : undefined}
                    className={cn(
                      "flex h-7 shrink-0 items-center rounded-full bg-success/12 px-2.5 text-xs font-semibold text-success",
                      dietsEstimated && "border border-dashed border-success/40",
                    )}
                  >
                    {enumLabel("diet", diet)}
                    {dietsEstimated ? <span className="sr-only">{t("chips.estimatedSuffix")}</span> : null}
                  </span>
                ))}
                {(recipe.tags ?? []).slice(0, 12).map((tag) => (
                  <Link
                    key={tag}
                    href={`/library?tag=${encodeURIComponent(tag.toLowerCase())}`}
                    className="flex h-7 shrink-0 items-center rounded-full bg-secondary px-2.5 text-xs font-medium text-secondary-foreground hover:bg-accent"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            ) : null}
            {folders.length > 0 ? (
              // Folders are the Household's own groupings: outlined chips
              // with a folder icon, apart from the filled tags above.
              <div
                role="group"
                aria-label={t("header.folders")}
                className="scrollbar-none relative -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
              >
                {folders.map((folder) => (
                  <Link
                    key={folder.id}
                    href={libraryHref({ folder: folder.id })}
                    aria-label={t("header.folder", { name: folder.name })}
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-xs font-semibold text-foreground hover:bg-secondary"
                  >
                    <FolderIcon aria-hidden="true" className="size-3.5 text-primary" />
                    {folder.name}
                  </Link>
                ))}
              </div>
            ) : null}
          </header>

          <MetaRow recipe={recipe} />
          {recipe.judgment !== "discarded" ? (
            <CookSoonPanel recipe={recipe} memberName={memberName}>
              <PlanRecipeButton recipe={recipe} />
            </CookSoonPanel>
          ) : null}
          <JudgmentControls recipe={recipe} />

          {recipe.linkOnly ? (
            <section className="flex flex-col gap-3 rounded-2xl bg-accent p-5 text-accent-foreground">
              <div className="flex flex-col gap-1">
                <h2 className="font-heading text-xl font-semibold">{t("linkOnly.title")}</h2>
                <p className="text-sm opacity-85">{t("linkOnly.text")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="touch" disabled={parseSource.isPending} onClick={() => parseSource.mutate()}>
                  {parseSource.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <SparklesIcon data-icon="inline-start" aria-hidden="true" />
                  )}
                  {t("linkOnly.captureAgain")}
                </Button>
                <a
                  href={sourceUrl ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants({ variant: "outline", size: "touch" }), "bg-card")}
                >
                  {openOriginalLabel}
                  <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
                </a>
              </div>
              {parseSource.error ? (
                <p className="text-sm text-destructive" role="alert">
                  {errorMessage(parseSource.error)}
                </p>
              ) : null}
            </section>
          ) : null}

          {ingredients.length > 0 || steps.length > 0 ? (
            <div className="grid gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-14">
              {ingredients.length > 0 ? (
                <div className="lg:sticky lg:top-18 lg:self-start">
                  <IngredientList
                    ingredients={ingredients}
                    servings={recipe.servings}
                    yieldText={recipe.yieldText}
                    recipeId={recipe.id}
                    large={cookMode}
                  />
                </div>
              ) : null}
              <div className="flex flex-col gap-6">
                {steps.length > 0 ? (
                  <section className="flex flex-col gap-5" aria-labelledby="steps-title">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 id="steps-title" tabIndex={-1} className={cn(BELOW_BAR, "font-heading text-2xl font-semibold tracking-tight")}>
                        {t("steps.title")}
                      </h2>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={cookMode}
                        onClick={() => setCookMode((value) => !value)}
                        className={cn(
                          "flex h-11 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors",
                          cookMode
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-card hover:bg-accent",
                        )}
                      >
                        <ChefHatIcon aria-hidden="true" className="size-4" />
                        {cookMode ? t("steps.cookModeOn") : t("steps.cookModeOff")}
                      </button>
                    </div>
                    {cookMode ? (
                      <p className="-mt-2 text-xs text-muted-foreground">
                        {wakeLockSupported
                          ? t("steps.cookModeAwake")
                          : t("steps.cookModeNoWakeLock")}
                      </p>
                    ) : null}
                    <StepList steps={steps} large={cookMode} />
                  </section>
                ) : null}

                {recipe.instructionsHandoff && sourceUrl ? (
                  <section className="flex flex-col gap-3 rounded-2xl bg-secondary p-5">
                    <h2 className="font-heading text-xl font-semibold">
                      {t("handoff.title", { platform: platformLabel })}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {t("handoff.text")}
                    </p>
                    <a
                      href={sourceUrl ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(buttonVariants({ size: "xl" }), "self-start")}
                    >
                      {openOriginalLabel}
                      <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
                    </a>
                  </section>
                ) : null}

                {text.notes ? (
                  <section className="flex flex-col gap-2 rounded-2xl bg-highlight/25 p-5">
                    <h2 className="font-heading text-xl font-semibold">{t("notes.title")}</h2>
                    <p className="whitespace-pre-line text-[15px] leading-6 [overflow-wrap:anywhere]">{text.notes}</p>
                  </section>
                ) : null}
              </div>
            </div>
          ) : null}

          {canReadVideo ? (
            <ReadFromVideoPanel
              pending={readVideo.isPending}
              error={readVideo.error ? (errorMessage(readVideo.error) ?? null) : null}
              onRead={() => readVideo.mutate()}
            />
          ) : null}

          {embed && !playback?.videoUrl && (!watchOnly || videoDownloader) ? (
            <GetVideoPanel
              pending={getVideo.isPending}
              error={getVideo.error ? (errorMessage(getVideo.error) ?? null) : null}
              onGet={() => getVideo.mutate()}
            />
          ) : getVideo.isSuccess ? (
            <p className="flex items-center gap-2 text-sm text-success" role="status">
              <CheckIcon aria-hidden="true" className="size-4" />
              {t("getVideo.saved")}
            </p>
          ) : null}

          <footer className="flex flex-col gap-3 border-t pt-6 pb-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>
              <Trans
                t={t}
                i18nKey="footer.source"
                values={{
                  label: sourceUrl
                    ? (sourceLabel(source, language) ?? "")
                    : [sourceLabel(source, language), sourcePageLabel(source, language)]
                        .filter(Boolean)
                        .join(", "),
                }}
                components={{
                  source: sourceUrl ? (
                    <a
                      href={sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    />
                  ) : (
                    <span className="font-medium text-foreground" />
                  ),
                }}
              />
              {discoverySources.map((discovery) => (
                <span key={discovery.id}>
                  {" · "}
                  <a
                    href={discovery.url ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {seenOnLabel(discovery, language)}
                  </a>
                </span>
              ))}
              {recipe.createdAt ? (
                <>
                  {" · "}
                  {t("footer.captured", {
                    date: formatDate(String(recipe.createdAt), language, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }),
                  })}
                </>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2">
              {source.normalizedUrl && !recipe.linkOnly ? (
                <Button
                  variant="outline"
                  size="touch"
                  disabled={parseSource.isPending}
                  onClick={() => parseSource.mutate()}
                >
                  {parseSource.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <SparklesIcon data-icon="inline-start" aria-hidden="true" />
                  )}
                  {t("linkOnly.captureAgain")}
                </Button>
              ) : null}
              {sourceUrl ? (
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: "outline", size: "touch" })}
                >
                  {openOriginalLabel}
                  <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
                </a>
              ) : null}
              <Link
                href={`/recipes/${recipe.id}/edit`}
                className={buttonVariants({ variant: "outline", size: "touch" })}
              >
                <PencilIcon data-icon="inline-start" aria-hidden="true" />
                {t("actions.edit", { ns: "common" })}
              </Link>
            </div>
          </footer>
        </div>
        <CookBar recipe={recipe} hasSteps={steps.length > 0} hasIngredients={ingredients.length > 0} />
        {frameImage.sheet}
        <FoldersSheet
          open={foldersOpen}
          onOpenChange={(open) => {
            setFoldersOpen(open);
            if (!open) setFolders.reset();
          }}
          selected={folders.map(({ id }) => id)}
          onChange={(folderIds) => setFolders.mutate(folderIds)}
          error={setFolders.error ? errorMessage(setFolders.error) : undefined}
        />
      </div>
    </main>
  );
}
