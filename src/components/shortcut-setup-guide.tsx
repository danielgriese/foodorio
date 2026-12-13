"use client";

import { useSyncExternalStore } from "react";
import { Trans, useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { CopyField } from "./copy-field";

/**
 * Step-by-step setup of the iPhone "Save to Foodorio" Shortcut, for the
 * Household screen and /household/share-setup. Action names follow Apple's
 * Shortcuts User Guide. Steps Apple's guide does not confirm carry a "Check on
 * your phone" note.
 */

export const SHARE_ENDPOINT_PATH = "/api/captures/share";
/** What the member types into the Shortcut. Code: the same in every language. */
const SHARE_REQUEST = {
  method: "POST",
  headerName: "Authorization",
  textKey: "text",
  tokenKey: "token",
  messageKey: "message",
} as const;

const noSubscription = () => () => undefined;

/** This app's origin: the browser's on the client, the configured one on the server. */
export function useAppOrigin(): string {
  return useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => process.env.NEXT_PUBLIC_APP_URL ?? "https://foodorio.vercel.app",
  );
}

function CheckOnPhone({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation("shortcut");

  return (
    <span className="mt-1 block text-[13px] leading-[18px] text-muted-foreground">
      <span className="font-medium text-foreground">{t("guide.checkOnPhone.label")}</span>{" "}
      {children ?? t("guide.checkOnPhone.default")}
    </span>
  );
}

function Code({ children }: { children?: React.ReactNode }) {
  return (
    <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.9em] break-all">
      {children}
    </code>
  );
}

function Steps({ start = 1, children }: { start?: number; children: React.ReactNode }) {
  return (
    <ol
      start={start}
      className="flex list-decimal flex-col gap-2.5 pl-6 text-[17px] leading-7 marker:font-semibold marker:text-primary"
    >
      {children}
    </ol>
  );
}

function Part({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-heading text-lg font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function ShortcutSetupGuide({
  token,
  className,
}: {
  /** The member's new share token, when it is on screen right now. */
  token?: string;
  className?: string;
}) {
  const { t } = useTranslation("shortcut");
  const origin = useAppOrigin();
  const endpoint = `${origin}${SHARE_ENDPOINT_PATH}`;
  const tokenPlaceholder = `<${t("guide.values.tokenPlaceholder")}>`;
  const shortcutInput = `<${t("guide.values.shortcutInput")}>`;
  const shownToken = token ?? tokenPlaceholder;
  const header = `Bearer ${shownToken}`;
  const jsonBody = `{\n  "${SHARE_REQUEST.textKey}": "${shortcutInput}"\n}`;
  const jsonBodyWithToken = `{\n  "${SHARE_REQUEST.textKey}": "${shortcutInput}",\n  "${SHARE_REQUEST.tokenKey}": "${shownToken}"\n}`;
  const interimUrl = `${origin}/captures/share?text=`;
  // Action names the member searches for sit in the texts; values the member
  // types (header name, JSON keys, method) are code and stay out of them.
  const code = { code: <Code /> };

  return (
    <div className={cn("flex flex-col gap-7", className)} data-testid="shortcut-setup-guide">
      <p className="text-muted-foreground">{t("guide.intro")}</p>

      <div className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card">
        <p className="text-sm font-medium">{t("guide.paste.title")}</p>
        <CopyField label={t("guide.paste.address")} value={endpoint} />
        <CopyField
          label={t("guide.paste.header")}
          value={header}
          copyLabel={token ? undefined : t("guide.paste.copyTemplate")}
        />
        {token ? null : (
          <p className="-mt-2 text-sm text-muted-foreground">
            <Trans
              t={t}
              i18nKey="guide.paste.replacePlaceholder"
              components={{ placeholder: <Code>{tokenPlaceholder}</Code> }}
            />
          </p>
        )}
        <CopyField label={t("guide.paste.body")} value={jsonBody} />
      </div>

      <Part title={t("guide.create.title")}>
        <Steps>
          <li>{t("guide.create.openApp")}</li>
          <li>{t("guide.create.tapPlus")}</li>
          <li>
            <Trans t={t} i18nKey="guide.create.rename" components={code} />
            <CheckOnPhone>{t("guide.create.renameNote")}</CheckOnPhone>
          </li>
          <li>
            {t("guide.create.shareSheet")}
            <CheckOnPhone />
          </li>
          <li>{t("guide.create.inputTypes")}</li>
          <li>{t("guide.create.noInput")}</li>
        </Steps>
      </Part>

      <Part title={t("guide.send.title")}>
        <Steps start={7}>
          <li>
            <Trans t={t} i18nKey="guide.send.addAction" components={code} />
          </li>
          <li>{t("guide.send.pasteAddress")}</li>
          <li>{t("guide.send.moreOptions")}</li>
          <li>
            <Trans t={t} i18nKey="guide.send.method" components={{ method: <span>{SHARE_REQUEST.method}</span> }} />
          </li>
          <li>
            <Trans
              t={t}
              i18nKey="guide.send.header"
              components={{ headerName: <Code>{SHARE_REQUEST.headerName}</Code> }}
            />
            <CheckOnPhone>{t("guide.send.headerNote")}</CheckOnPhone>
          </li>
          <li>{t("guide.send.requestBody")}</li>
          <li>
            <Trans
              t={t}
              i18nKey="guide.send.addField"
              components={{ textKey: <Code>{SHARE_REQUEST.textKey}</Code> }}
            />
          </li>
          <li>
            {t("guide.send.shortcutInput")}
            <CheckOnPhone>{t("guide.send.shortcutInputNote")}</CheckOnPhone>
          </li>
        </Steps>
      </Part>

      <Part title={t("guide.answer.title")}>
        <Steps start={15}>
          <li>
            <Trans t={t} i18nKey="guide.answer.dictionaryValue" components={code} />
          </li>
          <li>
            <Trans
              t={t}
              i18nKey="guide.answer.key"
              components={{ messageKey: <Code>{SHARE_REQUEST.messageKey}</Code> }}
            />
          </li>
          <li>
            <Trans t={t} i18nKey="guide.answer.notification" components={code} />
          </li>
          <li>{t("guide.answer.notificationText")}</li>
          <li>{t("guide.answer.done")}</li>
        </Steps>
      </Part>

      <Part title={t("guide.top.title")}>
        <Steps start={20}>
          <li>{t("guide.top.openSafari")}</li>
          <li>{t("guide.top.editActions")}</li>
          <li>
            {t("guide.top.favorite")}
            <CheckOnPhone />
          </li>
        </Steps>
      </Part>

      <Part title={t("guide.save.title")}>
        <Steps start={23}>
          <li>{t("guide.save.shareButton")}</li>
          <li>
            {t("guide.save.shareTo")}
            <CheckOnPhone>{t("guide.save.shareToNote")}</CheckOnPhone>
          </li>
          <li>{t("guide.save.tapShortcut")}</li>
          <li>
            {t("guide.save.allow", { host: new URL(endpoint).host })}
            <CheckOnPhone />
          </li>
          <li>{t("guide.save.notification")}</li>
        </Steps>
      </Part>

      <Part title={t("guide.headerFallback.title")}>
        <p>
          <Trans
            t={t}
            i18nKey="guide.headerFallback.text"
            components={{ tokenKey: <Code>{SHARE_REQUEST.tokenKey}</Code> }}
          />
        </p>
        <CopyField label={t("guide.headerFallback.bodyLabel")} value={jsonBodyWithToken} />
      </Part>

      <Part title={t("guide.simple.title")}>
        <p>
          <Trans
            t={t}
            i18nKey="guide.simple.actions"
            components={{ url: <Code>{interimUrl}</Code> }}
          />
        </p>
        <p>{t("guide.simple.safari")}</p>
        <p>{t("guide.simple.captureThis")}</p>
      </Part>

      <p className="text-sm text-muted-foreground">{t("guide.private")}</p>
    </div>
  );
}
