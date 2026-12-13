"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

import { CopyField } from "./copy-field";

/**
 * Step-by-step setup of the iPhone "Save to Foodorio" Shortcut, for the
 * Household screen and /household/share-setup. Action names follow Apple's
 * Shortcuts User Guide. Steps Apple's guide does not confirm carry a "Check on
 * your phone" note.
 */

export const SHARE_ENDPOINT_PATH = "/api/captures/share";
const TOKEN_PLACEHOLDER = "<your share token>";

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
  return (
    <span className="mt-1 block text-[13px] leading-[18px] text-muted-foreground">
      <span className="font-medium text-foreground">Check on your phone:</span>{" "}
      {children ?? "Apple's guide does not show this exact screen."}
    </span>
  );
}

function Code({ children }: { children: React.ReactNode }) {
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
  const origin = useAppOrigin();
  const endpoint = `${origin}${SHARE_ENDPOINT_PATH}`;
  const shownToken = token ?? TOKEN_PLACEHOLDER;
  const header = `Bearer ${shownToken}`;
  const jsonBody = `{\n  "text": "<Shortcut Input>"\n}`;
  const jsonBodyWithToken = `{\n  "text": "<Shortcut Input>",\n  "token": "${shownToken}"\n}`;
  const interimUrl = `${origin}/captures/share?text=`;

  return (
    <div className={cn("flex flex-col gap-7", className)} data-testid="shortcut-setup-guide">
      <p className="text-muted-foreground">
        You build the Shortcut once on each iPhone, in about 10 minutes. After that,
        you share an Instagram post to &quot;Save to Foodorio&quot; and Foodorio
        starts the Capture. You do not need to open Foodorio.
      </p>

      <div className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-card">
        <p className="text-sm font-medium">You paste these three things into the Shortcut:</p>
        <CopyField label="1. Foodorio address" value={endpoint} />
        <CopyField
          label="2. Authorization header value"
          value={header}
          copyLabel={token ? "Copy" : "Copy template"}
        />
        {token ? null : (
          <p className="-mt-2 text-sm text-muted-foreground">
            Replace <Code>{TOKEN_PLACEHOLDER}</Code> with the share token you copied
            on the Household screen.
          </p>
        )}
        <CopyField label="3. Request body (JSON) for reference" value={jsonBody} multiline />
      </div>

      <Part title="A. Create the Shortcut">
        <Steps>
          <li>Open the Shortcuts app.</li>
          <li>Tap the + button at the top right.</li>
          <li>
            Tap the name &quot;New Shortcut&quot; at the top, then tap Rename. Type{" "}
            <Code>Save to Foodorio</Code> and tap Done.
            <CheckOnPhone>on some iOS versions the name sits in a menu under the small arrow next to it.</CheckOnPhone>
          </li>
          <li>
            Tap the ⓘ (Details) button. Turn on &quot;Show in Share Sheet&quot;. Tap
            Done.
            <CheckOnPhone />
          </li>
          <li>
            The Shortcut now starts with &quot;Receive … from Share Sheet&quot;. Tap
            the blue word for the input types. Select only URLs and Text. Tap Done.
          </li>
          <li>
            In the same action, tap &quot;Continue&quot; next to &quot;If there&apos;s
            no input&quot;. Choose &quot;Get Clipboard&quot;.
          </li>
        </Steps>
      </Part>

      <Part title="B. Send the link to Foodorio">
        <Steps start={7}>
          <li>
            Tap the search field at the bottom. Type <Code>Get Contents of URL</Code>{" "}
            and tap that action.
          </li>
          <li>Tap &quot;URL&quot; in the new action and paste the Foodorio address (1).</li>
          <li>Tap the small arrow in the action to show more options.</li>
          <li>Tap Method and choose POST.</li>
          <li>
            Under Headers, tap &quot;Add new header&quot;. For Key, type{" "}
            <Code>Authorization</Code>. For Text, paste the header value (2).
            <CheckOnPhone>the Headers setting is not in Apple&apos;s guide. If Foodorio answers &quot;did not accept this share token&quot; although you pasted it, use the variant below.</CheckOnPhone>
          </li>
          <li>Tap Request Body and choose JSON.</li>
          <li>
            Tap &quot;Add new field&quot; and choose Text. For Key, type{" "}
            <Code>text</Code>.
          </li>
          <li>
            Tap the value field next to it. Above the keyboard, tap &quot;Shortcut
            Input&quot;.
            <CheckOnPhone>if you do not see it, tap &quot;Select Variable&quot; and then &quot;Shortcut Input&quot;.</CheckOnPhone>
          </li>
        </Steps>
      </Part>

      <Part title="C. Show Foodorio's answer">
        <Steps start={15}>
          <li>
            Search for <Code>Get Dictionary Value</Code> and tap it. It reads &quot;Get
            Value for Key in Contents of URL&quot;.
          </li>
          <li>
            Tap &quot;Key&quot; and type <Code>message</Code>.
          </li>
          <li>
            Search for <Code>Show Notification</Code> and tap it.
          </li>
          <li>
            Delete the text &quot;Hello World!&quot; in that action. Above the keyboard,
            tap &quot;Dictionary Value&quot;.
          </li>
          <li>Tap Done at the top right.</li>
        </Steps>
      </Part>

      <Part title="D. Put it at the top of the share sheet">
        <Steps start={20}>
          <li>Open a web page in Safari and tap the Share button.</li>
          <li>Scroll to the end of the list and tap &quot;Edit Actions…&quot;.</li>
          <li>
            Tap the green + next to &quot;Save to Foodorio&quot; to add it to
            Favorites. Drag it to the top. Tap Done.
            <CheckOnPhone />
          </li>
        </Steps>
      </Part>

      <Part title="E. Save an Instagram post">
        <Steps start={23}>
          <li>In Instagram, tap the Share button (the paper plane) under the post.</li>
          <li>
            In the row at the bottom, tap &quot;Share to…&quot; (or &quot;More&quot;).
            The iPhone share sheet opens.
            <CheckOnPhone>Instagram names this button differently between versions. If it shows no iPhone share sheet, tap &quot;Copy link&quot;, then run &quot;Save to Foodorio&quot; from the Shortcuts app: it reads the copied link.</CheckOnPhone>
          </li>
          <li>Tap &quot;Save to Foodorio&quot;.</li>
          <li>
            The first time, your iPhone asks if the Shortcut may connect to{" "}
            {new URL(endpoint).host}. Tap Allow.
            <CheckOnPhone />
          </li>
          <li>
            A notification says &quot;Saved to Foodorio: capturing…&quot;. Open
            Foodorio later to review the Capture.
          </li>
        </Steps>
      </Part>

      <Part title="If the header does not work">
        <p>
          Put the token in the body instead. In step 11, add no header. In step 13,
          add a second Text field: Key <Code>token</Code>, Text: your share token.
        </p>
        <CopyField label="Request body with the token" value={jsonBodyWithToken} multiline />
      </Part>

      <Part title="No Shortcut yet? A simpler one works today">
        <p>
          A Shortcut with three actions: &quot;URL Encode&quot; the Shortcut Input,
          then &quot;URL&quot; <Code>{interimUrl}</Code> followed by the encoded text,
          then &quot;Open URLs&quot;.
        </p>
        <p>
          It opens Foodorio in Safari, so you must be signed in to Foodorio in Safari
          (open your access link there once).
        </p>
        <p>Foodorio shows the link: tap &quot;Capture this&quot; for each Recipe.</p>
      </Part>

      <p className="text-sm text-muted-foreground">
        Keep the share token private. It can only start Captures for your Household; it
        cannot read your Recipes or sign anyone in. If your phone gets lost, remove the
        token on the Household screen.
      </p>
    </div>
  );
}
