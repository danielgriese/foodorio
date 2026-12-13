"use client";

import { InboxIcon, LinkIcon } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

import { Button, buttonVariants } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { useSubmitCapture } from "./capture-form";
import { PageBody, PageHeader } from "./page-layout";

/**
 * Confirm screen for a link shared into Foodorio. Opening this page never
 * creates a Capture; only the "Capture this" button does.
 */
export function ShareApp({ url }: { url: string | null }) {
  const { t } = useTranslation("capture");
  const { errorMessage } = useServerMessage();
  const submit = useSubmitCapture();

  return (
    <>
      <PageHeader title={t("share.title")} />
      <PageBody className="max-w-xl gap-6 pt-2 pb-10 lg:mx-0">
        {url ? (
          <div className="flex flex-col gap-4 rounded-3xl bg-secondary p-5">
            <p className="text-[15px]">{t("share.question")}</p>
            <p
              className="flex items-start gap-2 rounded-xl bg-background px-3 py-3 text-sm break-all"
              data-testid="shared-url"
            >
              <LinkIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {url}
            </p>
            <Button
              type="button"
              size="xl"
              disabled={submit.isPending}
              onClick={() => submit.mutate(url)}
            >
              {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
              {t("share.capture")}
            </Button>
            <FieldError>{errorMessage(submit.error)}</FieldError>
            <Link
              href="/captures"
              className={cn(buttonVariants({ variant: "ghost", size: "touch" }), "self-start")}
            >
              {t("share.notNow")}
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-3xl bg-secondary p-5">
            <InboxIcon aria-hidden="true" className="size-6 text-primary" />
            <p className="text-[15px]">{t("share.noLink")}</p>
            <Link href="/captures" className={cn(buttonVariants({ size: "xl" }), "self-start")}>
              {t("share.openCapture")}
            </Link>
          </div>
        )}
      </PageBody>
    </>
  );
}
