# Plan PR 1: live run and captures

The record of the builder's live run for [plan PR 1](../../plan.md), kept here because the `qa-logs` branch arrives with plan PR 2.

## What was run

On 2026-12-18 at 14:47 UTC, on the build host, at commit `ee47879`: a fresh clone, `npm ci`, `npm run dev`, then `npm run build` and `npm start`. The commands ran one after another at low priority. The browser was the Chromium already on the host (Playwright's headless shell, build 1255), started with `--no-sandbox` because the host does not allow its sandbox; it loaded only `localhost`.

| Step | Result |
|---|---|
| `npm ci` in the fresh clone | 373 packages, 0 vulnerabilities |
| `npm run build` in the fresh clone | passes: `/` is static, `/healthz` is dynamic |
| Working tree after `dev`, `build` and `start` | clean |

| Check | `npm run dev` | Built app (`npm start`) |
|---|---|---|
| `GET /healthz` | 200 `ok` | 200 `ok` |
| `Content-Security-Policy` | own origin only, plus `'unsafe-eval'` for scripts | own origin only |
| `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` | present on `/` and `/healthz` | present on `/` and `/healthz` |
| Addresses in the HTML that are not the site's own | none | none |
| Every request in Chromium's network log, at both sizes | `localhost` only | `localhost` only |
| Font files | all under `/_next/static/media/`, and Next.js's own development overlay font | all under `/_next/static/media/` |
| Content Security Policy reports in the console | none | none |

The automated checks (`lint`, `typecheck`, `unit`, `build`, `audit`) ran on GitHub Actions for the pull request; their logs are kept there.

## Captures

From the built app. Phone first.

![The page at 390 × 844](phone-390x844.png)

![The page at 1440 × 900](desktop-1440x900.png)

## Compared with look A

Against `design/looks/shots/a-phone-390x844.png` and `a-desktop-1440x900.png`. Each difference is content (the placeholder shows less than the home page), intended, or a defect.

| Part | Look A | This page | Kind |
|---|---|---|---|
| Paper background, pine wordmark, ink headline | as designed | the same tokens | no difference |
| Wordmark | Fraunces italic 600, 30 px on the phone and 36 px on the desktop, at the left edge of the frame | the same face, sizes and place | no difference |
| Header | search field, sign-in and cart beside the wordmark | wordmark only, so the hairline sits 54 px higher on the phone and 2 px higher on the desktop | content: the header arrives with plan PR 4 and 5 |
| Category row | eight round photographs | none | content: plan PR 5 |
| Headline | "Chợ họp trên mây, hàng về tận ngõ" | "Chợ đang dựng sạp, mời bạn quay lại sau", in the same face, sizes and two colours | content |
| Kicker, lead paragraph, two buttons, three perks | present | none | content: plan PR 5 |
| Hero photograph | the arch: 1 : 1.08 on the phone, 4 : 5 on the desktop, in the right-hand column | the same photograph, arch, proportions, column and width | no difference |
| Hero photograph's height on the page | below the category row and the text | higher up, because less is above it | content |
| Headline's place on the desktop | bottom of its cell, with the perks under it | centred beside the photograph | intended: it is the only text |
| Below the photograph | the deal band | empty paper | content: plan PR 5 |

No defect remains.
