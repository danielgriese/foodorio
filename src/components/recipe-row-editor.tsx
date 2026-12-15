"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ClipboardPasteIcon,
  EllipsisIcon,
  GripVerticalIcon,
  PlusIcon,
  TrashIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { pastedRows, type RecipeRow } from "./recipe-rows";

function SortableRow({
  row,
  label,
  number,
  children,
}: {
  row: RecipeRow;
  label: string;
  number?: number;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("recipeForm");
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex items-start gap-1 py-1 motion-reduce:transition-none!",
        row.kind === "heading" && "mt-2 rounded-lg bg-secondary",
        isDragging && "relative z-10 rounded-xl bg-card shadow-raised ring-2 ring-primary/50",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("rows.drag", { label })}
        className="-ml-2 flex min-h-11 w-11 shrink-0 cursor-grab touch-none flex-col items-center justify-center gap-1 rounded-lg text-muted-foreground select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing"
      >
        {number !== undefined ? (
          <span
            aria-hidden="true"
            className="mt-2 flex size-7 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground"
          >
            {number}
          </span>
        ) : null}
        <GripVerticalIcon aria-hidden="true" className="size-5" />
      </button>
      {children}
    </li>
  );
}

export function RecipeRowEditor({
  kind,
  rows,
  onChange,
}: {
  kind: "ingredients" | "steps";
  rows: RecipeRow[];
  onChange: (rows: RecipeRow[]) => void;
}) {
  const { t } = useTranslation("recipeForm");
  const steps = kind === "steps";
  const [pasteOpen, setPasteOpen] = useState(false);
  const [paste, setPaste] = useState("");
  const firstId = rows.reduce((id, row) => Math.max(id, row.id + 1), 0);
  const inputId = (id: number) => `recipe-${kind}-${id}`;
  function insert(index: number, heading = false) {
    const next = rows.slice();
    next.splice(index, 0, { id: firstId, kind: heading ? "heading" : "item", text: "" });
    onChange(next);
    requestAnimationFrame(() => document.getElementById(inputId(firstId))?.focus());
  }
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = rows.map((row) => row.id);
  const position = (id: UniqueIdentifier) => rows.findIndex((row) => row.id === id) + 1;
  function move(index: number, to: number) {
    if (index !== to) onChange(arrayMove(rows, index, to));
  }
  const numbers = new Map(
    rows.filter((row) => row.kind === "item").map((row, i) => [row.id, i + 1]),
  );
  const addLabel = steps ? t("rows.addStep") : t("rows.addIngredient");
  const pasteLabel = steps ? t("rows.pasteSteps") : t("rows.pasteIngredients");
  return (
    <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`recipe-${kind}-title`}>
      <div className="flex items-center justify-between gap-2">
        <h2
          id={`recipe-${kind}-title`}
          className="font-heading text-xl font-semibold tracking-tight"
        >
          {steps ? t("fields.steps") : t("fields.ingredients")}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="touch"
          className="-mr-2 px-2"
          aria-label={pasteLabel}
          title={pasteLabel}
          onClick={() => setPasteOpen(true)}
        >
          <ClipboardPasteIcon aria-hidden="true" />
          <span className="max-[370px]:sr-only">{t("rows.paste")}</span>
        </Button>
      </div>
      <DndContext
        id={`recipe-${kind}`}
        sensors={sensors}
        modifiers={[restrictToVerticalAxis]}
        collisionDetection={closestCenter}
        accessibility={{
          screenReaderInstructions: { draggable: t("rows.instructions") },
          announcements: {
            onDragStart: ({ active }) => t("rows.picked", { position: position(active.id) }),
            onDragOver: ({ over }) =>
              over
                ? t("rows.over", { position: position(over.id), total: rows.length })
                : undefined,
            onDragEnd: ({ over }) =>
              over ? t("rows.dropped", { position: position(over.id) }) : t("rows.cancelled"),
            onDragCancel: () => t("rows.cancelled"),
          },
        }}
        onDragEnd={({ active, over }) => {
          if (over) move(position(active.id) - 1, position(over.id) - 1);
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol className="divide-y divide-border/70">
            {rows.map((row, index) => {
              const heading = row.kind === "heading";
              const number = numbers.get(row.id);
              const label = heading
                ? t("rows.heading")
                : steps
                  ? t("rows.step", { number })
                  : t("rows.ingredient", { number });
              return (
                <SortableRow
                  key={row.id}
                  row={row}
                  label={label}
                  number={steps ? number : undefined}
                >
                  <Textarea
                    id={inputId(row.id)}
                    aria-label={label}
                    placeholder={label}
                    rows={1}
                    enterKeyHint="next"
                    className={cn(
                      "min-h-11 min-w-0 flex-1 resize-none scroll-mt-24 border-transparent bg-transparent px-1 py-2.5 leading-6 focus-visible:bg-background",
                      heading && "font-semibold text-primary",
                    )}
                    value={row.text}
                    onChange={(event) => {
                      const value = event.target.value;
                      const next = rows.slice();
                      if (value.includes("\n")) {
                        next.splice(index, 1, ...pastedRows(value, firstId));
                      } else {
                        next[index] = { ...row, text: value };
                      }
                      onChange(next);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        insert(index + 1);
                      }
                    }}
                  />
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-touch"
                          aria-label={t("rows.options", { label })}
                        />
                      }
                    >
                      <EllipsisIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuGroup>
                        <DropdownMenuItem className="min-h-11" onClick={() => insert(index + 1)}>
                          <PlusIcon />
                          {addLabel}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="min-h-11" onClick={() => insert(index, true)}>
                          <PlusIcon />
                          {t("rows.headingBefore")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="min-h-11"
                          disabled={!index}
                          onClick={() => move(index, index - 1)}
                        >
                          <ArrowUpIcon />
                          {t("rows.up")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="min-h-11"
                          disabled={index === rows.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          <ArrowDownIcon />
                          {t("rows.down")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="min-h-11"
                          variant="destructive"
                          onClick={() => onChange(rows.filter((item) => item !== row))}
                        >
                          <TrashIcon />
                          {t("actions.delete", { ns: "common" })}
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SortableRow>
              );
            })}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap gap-1">
        <Button size="touch" variant="outline" type="button" onClick={() => insert(rows.length)}>
          <PlusIcon data-icon="inline-start" />
          {addLabel}
        </Button>
        <Button
          size="touch"
          variant="ghost"
          type="button"
          onClick={() => insert(rows.length, true)}
        >
          {t("rows.heading")}
        </Button>
      </div>
      <Sheet open={pasteOpen} onOpenChange={setPasteOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[85dvh] max-w-2xl overflow-y-auto rounded-t-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="gap-2 p-0 pr-6">
            <SheetTitle>{pasteLabel}</SheetTitle>
            <SheetDescription>
              {steps ? t("fields.stepsHint") : t("fields.ingredientsHint")}
            </SheetDescription>
          </SheetHeader>
          <Textarea
            rows={6}
            className="min-h-36"
            aria-label={pasteLabel}
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
          />
          <Button
            type="button"
            size="xl"
            disabled={!paste.trim()}
            onClick={() => {
              onChange([...rows, ...pastedRows(paste, firstId)]);
              setPaste("");
              setPasteOpen(false);
            }}
          >
            {t("actions.add", { ns: "common" })}
          </Button>
        </SheetContent>
      </Sheet>
    </section>
  );
}
