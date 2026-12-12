# Share to Foodorio from the Instagram share sheet

_Researched 2026-12-12 for GitHub ticket danielgriese/foodorio#38. Question: can the owner share an Instagram post straight into Foodorio as a Capture when Foodorio is installed only as a home-screen web app?_

Markers used below: **[Confirmed]** = read in a primary source on the date above. **[Not confirmed]** = no primary source found, or only community reports; test on a real device before relying on it.

## Decision

1. **iPhone: Web Share Target does not exist in Safari/WebKit, so it cannot be the iOS path.** Build an Apple Shortcut that receives the shared URL and sends it to Foodorio. Use a per-member token with a POST endpoint, or open a `/captures/share?url=…` confirmation page.
2. **Android: add `share_target` to the manifest.** Chrome and Samsung Internet support it for installed PWAs. Parse the Instagram link out of `text`.
3. **Both: ship the same confirmation page** (`/captures/share`) first. It is the shared landing place for every path, and it costs about half a day.
4. **Fallback today, zero build:** copy the link in Instagram and use the paste button in `/captures`.

Effort and order are in [Recommendation](#4-recommendation-for-a-2-person-household).

## 1. Web Share Target (`share_target` in the manifest)

### What the spec and docs say

- **[Confirmed]** `share_target` registers an installed PWA in the system share dialog. Members: `action` (required), `params` (required: `title`, `text`, `url`, `files`), `method` (`GET` or `POST`), `enctype`. MDN: [share_target](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target).
- **[Confirmed]** MDN says the PWA "must be installed" before it can be a target. MDN marks the feature experimental with limited availability (not Baseline).
- **[Confirmed]** The spec is an early WICG draft. User agents MUST support the Web App Manifest; Web Share support is optional. `action` must be in manifest scope and on a potentially trustworthy origin. The spec says to use `POST` for actions with side effects. [WICG Web Share Target](https://wicg.github.io/web-share-target/). (The `w3.org/TR/web-share-target` URL returned 404 on this date, so this is a WICG draft, not a W3C Recommendation.)
- **[Confirmed]** Chrome: Android Chrome 76+, desktop Chrome 89+. The app must meet Chrome's installability criteria and the user must install it before it appears as a target. Only one `share_target` per manifest. [Chrome docs: Receiving shared data with the Web Share Target API](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target).

### Support by browser (as of 2026-12-12)

Source: [caniuse mirror of MDN browser-compat-data](https://caniuse.com/mdn-manifests_webapp_share_target). The MDN page's own compat table did not render for the fetcher, so the caniuse page (which is built from the same data) is the evidence.

| Browser | Support | Status |
| --- | --- | --- |
| Chrome Android | Yes (listed at v159; Chrome docs say 76+) | **[Confirmed]** |
| Samsung Internet | Yes from 12.0 (4 to 11.2: no) | **[Confirmed]** |
| Edge (Chromium) | Yes from 89 | **[Confirmed]** |
| Firefox Android | No (v162) | **[Confirmed]** as "not supported" in the data. |
| Safari iOS / iPadOS | No, through 27.2 | **[Confirmed]** as "not supported" in the data. |

### WebKit status on iOS / iPadOS (the question that decides the iOS path)

- **[Confirmed] Not shipped.** WebKit bug [194593 "Add support for Web Share Target API"](https://bugs.webkit.org/show_bug.cgi?id=194593) is status NEW, unassigned, P2 enhancement. Last activity read on 2026-12-12: a comment dated 2026-12-04 from a developer asking for the feature. Comments in 2026-04 and 2026-05 also ask for it. No WebKit engineer has committed to it.
- **[Confirmed] Standards position is "neutral", with concerns.** The WebKit position was closed on 2023-03-23 as neutral. Stated concerns: a website could appear in the share sheet and impersonate a popular app, and a worry about creating "an 'installed web' and a regular web." [WebKit standards-positions #11](https://github.com/WebKit/standards-positions/issues/11).
- **[Confirmed] Not in the recent release notes I could read.** The [WWDC25 / Safari 26 post](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-in-safari-26-beta/) has no share-target mention. In the [WebKit Features for Safari 27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/) post, a keyword search of the full text found no Web Share Target item. Caveat: the fetch tool summarised the page in two parts, so a miss is strong evidence, not proof. The caniuse data also says Safari iOS 27.2 is "not supported".
- **Not to confuse:** the outbound `navigator.share()` works on iOS. It sends content out of a web app. It does not let a web app receive.

### Does an installed PWA appear in Instagram's share sheet on Android?

- **[Confirmed, general]** On Android, an installed PWA with a `share_target` registers as a target in the system share sheet. Any app that uses the Android share intent (`ACTION_SEND`) lists it. Chrome docs: the app must be installed first.
- **[Not confirmed, Instagram-specific]** I found no Instagram or Meta source that says Instagram's "Share to…" opens the Android system sheet for a post link. Third-party guides describe the paper-airplane "Share to…" option and a separate "Copy link" option, but those are not primary sources. Test on the owner's phone.
- **[Confirmed, general]** On Android, the `url` field arrives empty because Android's share system has no URL field. The link usually arrives in `text`, sometimes in `title`. Chrome's guidance: if `url` is missing, scan `text` for a URL. Validate everything, because other apps may fill fields wrongly. Same Chrome doc.
- **[Not confirmed]** Exactly what text Instagram puts in `text` (bare permalink, or a sentence plus the link). Design the parser to accept both: extract the first `https://www.instagram.com/(p|reel|tv)/…` match.

## 2. iOS path: Apple Shortcut

All items here come from Apple's Shortcuts User Guide unless marked. Apple's guide is thin on headers and share-sheet input types, so several items are **[Not confirmed]** and need a device test.

### 2a. Does Instagram on iOS expose Shortcuts?

- **[Confirmed, general]** A shortcut with "Show in Share Sheet" on appears in the iOS share sheet for content it accepts. Apple: [Receive content from share sheets](https://support.apple.com/guide/shortcuts/receive-content-from-share-sheets-apd163eb9f95/ios). That page names text and images as examples. It does not list URLs, so URL input is **[Not confirmed]** from Apple's page (it is widely used in practice).
- **[Not confirmed]** That Instagram's in-app "Share to…" opens the full iOS share sheet that includes Shortcuts, and what item type it passes (URL vs text). I found no Meta or Apple source. Test it. The fallback if it does not: "Copy link" in Instagram, then run the shortcut from the home screen or widget, reading the clipboard.
- Design rule: make the shortcut accept URLs and text, and extract the Instagram permalink with a regex on the server. Do not trust the input type.

### 2b. Option A: Shortcut calls an HTTP endpoint ("Get Contents of URL")

- **[Confirmed]** "Get Contents of URL" supports GET, POST, PUT, PATCH, DELETE. POST/PUT/PATCH add a Request Body that can be JSON, Form, or File. [Apple: Request your first API](https://support.apple.com/guide/shortcuts/apd58d46713f/ios).
- **[Not confirmed from Apple]** Custom request headers. Apple's page does not describe the Headers setting. Community threads on discussions.apple.com report problems with some headers and JSON bodies ([example thread](https://discussions.apple.com/thread/251563782)), and these are anecdotal. In practice the Headers field exists, but test `Authorization: Bearer <token>` on the owner's iOS version. If a header fails, put the token in the JSON body or the URL path as a fallback (a path token is a weaker choice: it appears in logs).
- A POST with a per-member token needs **no browser session**. It does not depend on cookie jars at all. This is the main reason to prefer it on iOS.
- Drawback: no UI. The shortcut must show a result ("Captured: …") through a "Show Notification" or "Show Result" action. Failures are silent unless the shortcut checks the response.

### 2c. Option B: Shortcut opens `https://<app>/captures/share?url=…`

- **[Confirmed]** The "Open URLs" action opens a URL built with the "URL" action. [Apple: URL schemes](https://support.apple.com/guide/shortcuts/apd621a1ad7a/ios).
- **[Not confirmed]** Whether an `https://` URL from "Open URLs" opens the installed Home Screen web app or Safari. I found no Apple source. WebKit documents that iOS 16.4+ opens Home Screen **bookmarks** in the default browser, and a web app opens as its own app. [WebKit: Web Push for Web Apps](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/). That page does not say that a link tapped elsewhere is routed into an installed web app. Working assumption: it opens the default browser, not the web app.
- **[Not confirmed, community only]** A `webapp://<app url>` scheme was reported in 2025-06 to open the installed web app on an iOS 26 beta. Reports in 2026-04 say it now fails with "address is invalid". [Glide community thread](https://community.glideapps.com/t/ios-26-beta-opening-an-installed-web-app-with-an-open-url-action/82464). Do not build on it.
- **Cookie/session separation: [Confirmed in part].** WebKit says Home Screen web apps run separately from Safari. The WWDC23 session and the "News from WWDC23" post say that when a user adds a site to the Dock (macOS), Safari copies the site's cookies into the web app, and nothing else is shared. I could not fetch the iOS-specific statement from Apple. Treat the iOS rule as: **the Home Screen web app and Safari keep separate cookie jars** ([WebKit: News from WWDC23](https://webkit.org/?p=14205)). Add-to-Home-Screen copy behaviour on iOS is **[Not confirmed]**.
- Consequence for Foodorio: the 30-day `payload-token` cookie lives in whichever jar the member signed in through. If Option B opens in Safari, the member needs a Foodorio session in Safari too (one more "personal access link" sign-in in Safari). It works, but it is a second login to keep alive, and it makes Option B a worse default than Option A.

### 2d. Distributing the Shortcut

- **[Confirmed]** A shortcut can be shared as an iCloud link, and **import questions** clear the marked fields on share and ask the recipient for their own answers at import. [Apple: Add import questions to shared shortcuts](https://support.apple.com/guide/shortcuts/apdf330fd3a0/ios). Use one import question for the personal token. The owner's own token is then not in the shared file.
- **[Not confirmed]** The "untrusted shortcut" warning flow and the iCloud-link steps (the "Share shortcuts" page returned only a table of contents). Expect the recipient to have to allow importing and to confirm the network request's domain on first run. Test the import on the second member's phone.
- Simpler for 2 people: the owner builds the shortcut on each phone, or shares an iCloud link and sends the token to the second member through a private channel. An iCloud link is long-lived and can be fetched by anyone who has it, so never bake the token into the shared file. Use the import question.

## 3. Other options (one line each)

- **Copy link + paste button in `/captures`: good fit as the zero-build fallback.** [Confirmed] `navigator.clipboard.readText()` needs a secure context and returns a Promise; it is Baseline widely available per [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/readText). [Not confirmed] Safari's per-read "Paste" prompt and its user-gesture rule; MDN's page has no Safari note. Safari 27 fixed "the Async Clipboard API to request paste access asynchronously" ([WebKit Features for Safari 27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/)). Use a button, never an on-load read. The existing `/captures` page already has a Link tab and a paste mode, so this is a small addition.
- **Incoming email bot ("forward a link to capture@…"): poor fit.** It needs an inbound mail provider, address-to-member mapping, and spoofing checks. Instagram has no "share by email" action in its post sheet that sends only a link. Not worth it for 2 people.
- **Message bot (Telegram/WhatsApp/Signal): poor fit for now.** Instagram's share sheet can send to chat apps, so it works. It adds a third-party service, webhook auth, and a bot account, for a result Shortcuts gives with less moving parts.

## 4. Recommendation for a 2-person household

Probably iPhone, not confirmed. Cover both.

| # | Build | Platform | Effort | Why this order |
| --- | --- | --- | --- | --- |
| 1 | `GET /captures/share?url=…` confirmation page (signed-in only; no auto-create) plus manifest `share_target` (GET, `params: {title, text, url}`) and a link-extraction helper | Android first, and the landing page for every path | ~0.5 day (the `from-page` route already has this confirm-then-submit pattern) | Smallest build, covers Android fully, and gives iOS Option B a page |
| 2 | Per-member Capture token (hashed in the DB, revocable, scoped to "create a Capture draft") and `POST /api/captures/share` that creates a Capture draft | iOS | ~1 day, plus ~0.5 day to write the Shortcut and test import on both phones | No browser-session dependency. The Shortcut is the only reliable iOS route |
| 3 | Paste button in the Link tab of `/captures` (`readText` on click) | Both | ~1 hour | Zero-setup fallback while 2 is built, and a fallback if "Share to…" does not show Shortcuts |

Do not build: email or message bots, a `webapp://` workaround, or a native wrapper.

Total: about 2 days for both platforms. If the owner only uses iPhone, build 3 first (1 hour), then 2 and 1.

### Security notes

1. **A GET with `?url=` must not create a Capture.** A `GET` that changes state is open to CSRF and link-prefetch. A `SameSite=lax` cookie, which Foodorio sets on `payload-token`, is still sent on a cross-site top-level GET navigation. Anyone could send a member a link that creates a Capture. So `/captures/share` must only **show** the URL and a "Capture" button. The button submits a same-origin POST (as the bookmarklet's `/captures/from-page` already does). Use `Cache-Control: no-store` and `noindex`.
2. **No session means no data.** If there is no valid session, redirect to the sign-in notice and keep the `url` out of server logs and out of the redirect target. Do not store it in a query string that persists.
3. **Validate the URL on the server.** Accept only `http`/`https`. Extract the first URL from `text`. Cap the length (the existing routes cap at 2,000 characters for URLs). Reuse the existing Capture input validation in `src/capture/capture-inputs.ts`. Normalize Instagram permalinks as `docs/research/instagram-capture.md` describes, and never fetch Instagram media.
4. **POST route: token, not cookie.** A cross-site POST carries no cookie, so the `from-page` route used a confirm click. The token route replaces that with an explicit credential, so protect it:
   - Generate at least 128 random bits. Show it once. Store only a hash. One token per member, so a lost phone revokes one token.
   - Scope it to "create Capture draft". It must not read the library, sign in, or change membership.
   - Send it in the `Authorization: Bearer` header, not the URL (URLs reach logs and history). Use the body as a fallback only if the Shortcut cannot set the header.
   - Rate-limit per token. Reject non-JSON and cross-origin browser requests (check `Origin` is absent or matches), so a web page cannot use the token.
   - The access link in `/enter/[accessKey]` is a different, stronger credential (it signs a member in). Do **not** reuse the access key as the Shortcut token.
5. **Where the token lives.** The Shortcut stores it in its own actions. Use the import question so the iCloud link never contains it. Anyone with the member's phone and Shortcuts can read it, so make it revocable from the household member page.
6. **Share target, POST variant.** If `share_target` later uses `POST` (to carry files), browsers send that cross-site request without cookies, so handle it like `from-page`: show a confirm page. Keep `GET` for now, because only a link is needed.

## Open items to test on a real device (about 30 minutes)

1. Android: does the installed Foodorio PWA appear in Instagram's "Share to…" sheet, and which field holds the link?
2. iPhone: does Instagram's "Share to…" show Shortcuts, and does the shortcut receive a URL or text?
3. iPhone: does "Get Contents of URL" send an `Authorization` header on the owner's iOS version?
4. iPhone: does "Open URLs" with an `https://` link open the Home Screen web app or Safari, and does it keep the session?
5. Import the shared Shortcut on the second member's phone and check the import question flow.

## Sources

- MDN, [share_target](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target) (read 2026-12-12)
- WICG, [Web Share Target](https://wicg.github.io/web-share-target/) (early draft; read 2026-12-12)
- Chrome for Developers, [Receiving shared data with the Web Share Target API](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)
- caniuse / MDN BCD data, [share_target support](https://caniuse.com/mdn-manifests_webapp_share_target)
- WebKit Bugzilla, [194593](https://bugs.webkit.org/show_bug.cgi?id=194593); WebKit [standards-positions #11](https://github.com/WebKit/standards-positions/issues/11)
- WebKit blog, [WWDC25 / Safari 26](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-in-safari-26-beta/), [Safari 27.0 features](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/), [Web Push for Web Apps](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [News from WWDC23](https://webkit.org/?p=14205)
- Apple Shortcuts User Guide: [Receive content from share sheets](https://support.apple.com/guide/shortcuts/receive-content-from-share-sheets-apd163eb9f95/ios), [Request your first API](https://support.apple.com/guide/shortcuts/apd58d46713f/ios), [URL schemes](https://support.apple.com/guide/shortcuts/apd621a1ad7a/ios), [Import questions](https://support.apple.com/guide/shortcuts/apdf330fd3a0/ios)
- MDN, [Clipboard.readText](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/readText)
- Community only (not primary): [Glide thread on `webapp://`](https://community.glideapps.com/t/ios-26-beta-opening-an-installed-web-app-with-an-open-url-action/82464), [Apple Community on Get Contents of URL headers](https://discussions.apple.com/thread/251563782)
- Repo context: `docs/research/instagram-capture.md`, `src/app/manifest.ts`, `src/app/(frontend)/enter/[accessKey]/route.ts`, `src/app/(frontend)/captures/from-page/route.ts`
