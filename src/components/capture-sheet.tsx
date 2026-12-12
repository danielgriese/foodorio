"use client";

import { createContext, useContext, useMemo, useState } from "react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

// The Capture entry shown in the sheet. To use another entry component,
// change only this import; it receives `onCaptured` and `autoFocus`.
import { CaptureForm as CaptureEntry } from "./capture-form";

type CaptureSheetContext = { open: () => void };

const Context = createContext<CaptureSheetContext>({ open: () => {} });

/** Opens the "Add a recipe" Capture sheet from anywhere in the app. */
export function useCaptureSheet(): CaptureSheetContext {
  return useContext(Context);
}

export function CaptureSheetProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const value = useMemo(() => ({ open: () => setOpen(true) }), []);

  return (
    <Context.Provider value={value}>
      {children}
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92dvh] w-full max-w-xl gap-0 overflow-y-auto rounded-t-3xl border-0 bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:rounded-3xl"
        >
          <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-border" />
          <SheetHeader className="px-5 pt-4 pb-2">
            <SheetTitle className="text-2xl font-semibold">Add a recipe</SheetTitle>
            <SheetDescription>
              Capture a recipe from its Source. Foodorio reads it, then you review
              the Capture draft before it joins the Recipe library.
            </SheetDescription>
          </SheetHeader>
          <div className="px-5 pt-3 pb-2">
            <CaptureEntry autoFocus onCaptured={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </Context.Provider>
  );
}
