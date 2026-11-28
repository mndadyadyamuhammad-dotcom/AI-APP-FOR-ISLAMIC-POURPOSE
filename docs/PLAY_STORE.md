# Launching Abumusa AI on Google Play

Abumusa AI ships as one installable web app (PWA) served from
`https://o1eyy3pk2a.dev.ap-jt.com`. Google Play does not accept a website
directly: it accepts an **Android App Bundle (.aab)**. The standard, officially
supported way to turn this PWA into that bundle is a **Trusted Web Activity
(TWA)** built with Google's `bubblewrap` CLI. That build, the signing key and the
Play Console upload happen on a machine with the Android SDK — AppJet builds and
deploys the web app, not native Android binaries.

Everything on the web side is already in place (see "Already done" below). This
document is the remaining checklist for your machine.

## Already done in this repository

| Requirement | Where |
| --- | --- |
| Web app manifest with name, icons, theme, `id`, shortcuts | `client/public/manifest.webmanifest` |
| 192 px, 512 px and maskable 512 px icons | `client/public/icons/` |
| Service worker with offline fallback, no caching of `/api/*` | `client/public/sw.js` |
| Branded offline page | `client/public/offline.html` |
| Privacy policy page (Play requires a public URL) | `/privacy` route, `client/src/pages/Privacy.tsx` |
| Install button inside the app | `client/src/components/InstallButton.tsx` |
| HTTPS serving | AppJet hosting |
| Real AI backend (Google Gemini), key kept server-side | `server/config.js`, `server/ai/providers.js` |

## Step 1 — Verify installability

1. Open the live URL in Chrome on Android (or desktop Chrome).
2. DevTools → **Application → Manifest**: no errors, both icons resolve.
3. DevTools → **Application → Service Workers**: `sw.js` is *activated*.
4. Install the app and confirm it opens standalone (no address bar).
5. Run Lighthouse → *Installable* / PWA checks. Fix anything it reports before
   building the bundle.

## Step 2 — Install the TWA toolchain (on your machine)

Requires Node 20+ and a JDK 17+.

```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest https://o1eyy3pk2a.dev.ap-jt.com/manifest.webmanifest
```

`bubblewrap init` reads `android/twa-manifest.json` from this repository as a
starting point: package id `com.abumusa.ai`, launcher name, colours and icons are
already filled in. Review it, then:

```bash
cd android
bubblewrap build          # produces app-release-signed.aab and .apk
bubblewrap install        # optional: install the APK on a connected device
```

Keep the generated keystore (`android.keystore`) and its passwords safe and out
of Git — `android/.gitignore` already ignores it. Losing it means you cannot
update the app on Play unless you enabled Play App Signing.

## Step 3 — Prove the domain belongs to the app (Digital Asset Links)

A TWA only shows the site without a browser address bar when the site declares
the Android app. Play re-signs your bundle, so use the **SHA-256 fingerprint from
Play Console → App integrity → App signing key certificate**, not the local
keystore fingerprint.

1. Copy `docs/assetlinks.template.json`.
2. Replace `REPLACE_WITH_PLAY_APP_SIGNING_SHA256` with that fingerprint
   (colon-separated hex, exactly as Play shows it).
3. The file must be served at
   `https://o1eyy3pk2a.dev.ap-jt.com/.well-known/assetlinks.json`, with
   `Content-Type: application/json`.

Ask AppJet to publish the filled-in file: it needs a server route for
`/.well-known/assetlinks.json`. Until then the app still works; Chrome simply
shows a thin URL bar inside the TWA.

## Step 4 — Play Console

1. Create a developer account (one-time $25 fee) at
   <https://play.google.com/console>.
2. **Create app**: name `Abumusa AI`, type *App*, category *Education*, free.
3. **Internal testing** → upload the `.aab` from Step 2 → add your own account as
   a tester → install from the opt-in link → test on a real device.
4. Complete the required declarations before any production release:
   - **Privacy policy URL**: `https://o1eyy3pk2a.dev.ap-jt.com/privacy`
   - **Data safety**: email address (account management), user content
     (messages), shared with a third-party AI provider (Google Gemini) for
     app functionality; encrypted in transit; users can delete data in-app.
   - **Content rating** questionnaire, target audience 13+, ads: none.
   - **App access**: provide a demo account or state that registration is free
     in-app, so reviewers can reach the chat screen.
   - **AI-generated content** declaration: yes — answers are produced by Gemini.
5. **Production** → staged rollout. Start with 20%, watch the crash-free rate in
   Play Console, then increase.

## Store listing material

- Short description (80 chars):
  `A truthful AI assistant for study, science, coding and Islamic knowledge.`
- Full description: reuse the landing page copy in `client/src/pages/Landing.tsx`.
- Screenshots: at least 2 phone screenshots (min 320 px, 16:9 or 9:16). Take
  them from the deployed app: `/`, `/register`, `/chat` and `/settings`.
- Feature graphic: 1024×500. The logo mark is in `client/public/logo.svg`.

## What AppJet cannot do here

- Compile or sign the Android `.aab` (no Android SDK / Play credentials in this
  environment).
- Upload to Play Console or create the developer account.
- Verify Chrome's origin verification, which requires the signed bundle's
  fingerprint.

Everything above is deployable web work; the remaining steps need an Android
build machine and your Play account.

## Notes for users in the app

The in-app install button uses the browser's `beforeinstallprompt` event and,
when a browser withholds it (iOS Safari, desktop Firefox), explains the manual
"Add to Home Screen" route rather than pretending installation succeeded.
