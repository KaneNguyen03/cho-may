# Chợ Mây: three home-page looks

Throwaway static mockups for choosing the shop's visual direction. Same buyer home page and the same Vietnamese copy in each; only the look changes. Plain HTML and CSS, no build step: open any `index.html` in a browser.

| | Name | In one line | Palette | Type | Cards | Density |
|---|---|---|---|---|---|---|
| [A](a/index.html) | **Mây Tre** (rattan and bamboo) | A craft magazine: warm paper, pine green and slow serif headlines, so the photographs and the makers do the talking. | Paper `#f8f2e6`, pine `#1e4a3b`, ochre `#e2b13c`, ink `#2b2118` | Fraunces + Be Vietnam Pro | No box, tall 4:5 photo with a 6 px corner, text set on the page | Low: 2 columns on a phone, 4 on desktop, wide gutters |
| [B](b/index.html) | **Trời Mây** (sky and cloud) | A friendly app: soft sky background, indigo and butter yellow, everything rounded like a cloud. | Sky `#eef2ff`, indigo `#4338ca`, butter `#ffe08a`, mint `#d3f5e8` | Quicksand + Nunito Sans | White, 24 px corners, soft shadow, square photo inset in the card | Medium: 2 columns on a phone, 4 on desktop |
| [C](c/index.html) | **Chợ Đêm** (night market) | A night market: dark stalls, lantern-yellow prices and loud condensed capitals, with a lot on screen at once. | Night `#13111c`, lantern `#ffc531`, jade `#5ee0a8`, warm white `#f5efe2` | Barlow Condensed + Barlow | Square corners, 1 px outline, photo flush to the edge | High: 2 tight columns on a phone, 6 on desktop, deals as a list |

## Screenshots

In `shots/`, per variant:

- `<variant>-phone-390x844.png` and `<variant>-desktop-1440x900.png`: what is on screen at those viewport sizes.
- `<variant>-phone-full.jpg` and `<variant>-desktop-full.jpg`: the whole page at the same widths.

## What is in each page

Header with the "Chợ Mây" wordmark, search and cart; category row; hero; "Chợ chớp" flash-deal strip with a countdown and prices in ₫; a grid of 12 products with photo, name, price, rating and sold count; footer.

## Notes

- All three are original designs; none borrows the name, colours, layout, icons, photos or copy of an existing marketplace.
- Photographs are real, freely licensed and stored in `img/`; see [CREDITS.md](CREDITS.md). Icons are hand-drawn inline SVG.
- Fonts load from Google Fonts and all include the Vietnamese subset.
- Checked in each variant at 390 px and 1440 px: text contrast of at least 4.5:1, tap targets of at least 44 px, a visible focus ring, alt text on every image, no sideways scrolling.
- The countdown is static and links go nowhere: these are pictures of a look, not a working shop.
