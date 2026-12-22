# Brand Voice

Snapshot: 2026-10-22 (branch `claude/brand-line`). Design:
[brand line spec](../superpowers/specs/2026-10-22-brand-line-design.md).

## The line

*We don't know what we'll make next. We like art, and we promise it won't be
boring.* It replaced "original art" as the umbrella claim, because the shop
also sells museum reproductions, clothing, plant pots, phone cases and book
nooks. Our Story and the founder's letter still say it in full.

Since 2026-10-29 the homepage hero says only *Wherever it leads.*
(`BRAND.hero.headline`, pinned by `scripts/brand.node-test.mjs`). The "Enter the shop"
orb and label share one link below the words on phones and desktops.
The menu pill and the line rail also lead into the shop.

## Where copy lives

All brand sentences are in `app/content/brand.ts` (`BRAND`: hero, collection,
Our Story, Shop All, footer, SEO and manifest descriptions). Pages import them instead of holding their own strings, so a
wording change is one edit. The module uses relative imports only, so plain
Node tests can load it.

Labels:

- **our own work** / "our own prints": the studio capsules.
- **borrowed from museums** / "museum masterpieces": the artist-shop
  reproductions (Hokusai, Hiroshige, Kandinsky, Mondrian).
- Everything else is called what it is (phone case, tank top, pot, book nook).
- "Original" stays only where it means the source image, for example "print
  of the original artwork" on case and clothing pages.

## Copy guard

`scripts/brand.node-test.mjs` fails when any `.ts`/`.tsx` line under `app/`
(comment lines excepted) says "original art", "original work(s)", "original
piece", "something original", "original Clara Mendes" or "objects with soul".
It also pins the hero line and links and the 155-character limit on the home,
default and Our Story descriptions.

## Homepage order

Since 2026-10-23 the homepage is hero → line rail → trust strip → Letters from
Nicosia, then the site footer. The curiosity tiles (with their price chips) and
"The collection so far" left with every other band; each line keeps its own
page, and the rail leads there. Design:
[home rail spec](../superpowers/specs/2026-10-23-home-rail-design.md).

## Line rail

`app/lib/lineRail.ts` supplies seasonal photos for the arched gallery
frames on Shop all and the homepage. Shop all uses product-type filters,
while the homepage keeps the destination links below the hero
(Prints, Gifts, Blankets, Cushions, Mugs, Socks, Puzzles, Artists, Clothing,
Book Nooks, Cases, Your Sky, Pots), each with a link and a decorative picture (since 12
Nov 2026 one set of square still lifes on a warm cream backdrop with small
Christmas touches, made with the Codex image tool from our own product
photos, 360 px JPEGs in `public/images/line-rail/`). Blankets, Cushions and
Mugs (added 20 Nov 2026) open `/collections/all?type=<type>`, like Prints;
their Christmas pictures are square crops of the museum products' cosy
scenes, their year pictures crops of the plain product photos. Socks
(added 4 Dec 2026) open `/collections/all?type=Socks` and show while a sock
is on sale (`releasedArtProductTypes()`); since 10 Dec 2026 both their
pictures are a square crop of the Great Wave pair's worn photo (the flat
product photo before). Since 10 Dec 2026 both Clothing pictures are a
square crop of the Counter-Diagonal heavyweight hoodie worn, seen from
behind with its back print, in a warm room (made in ChatGPT from the
product's own back-view photo; a garment laid flat before).
Puzzles (added 9 Dec 2026, the owner: "i want them sellable with
chategorisation on the landing page") open
`/collections/all?type=Jigsaw+Puzzles` and show while a puzzle is on sale;
both their pictures are a square cut from the Irises puzzle's close-up
(loose pieces beside a finished corner), as no Christmas scene exists yet.
Since 11 Dec 2026 both Pots pictures are a square crop of Anna Atkins's
New Zealand Fern pot (cyanotype blue, a pothos, on a sunny sill), one of
the museum pots; a Pastel Forms pot before. The picture opens
`/pastel-forms`, which lists the museum pots under the Pastel picker.
`app/components/LineRail.tsx` renders them, one centred row from 1200px
(74px rings there, 120px on wide screens; gap `clamp(13px, 1.1vw, 36px)` so
thirteen fit with a desktop scrollbar; in that row each print is exactly as
wide as its ring, so a label wider than the ring, "Book Nooks" at 1200px,
runs a few pixels into the gaps) and a snap-scrolling row below,
with a thin scrollbar for a mouse. A line shows only
when released, with the navigation's gates (`publicArtists`,
`releasedBookNooks`, `PRODUCT_RELEASE_FLAGS`, `PERSONALISED_RELEASE_FLAGS`).
Tests: `scripts/lineRail.node-test.mjs`.

**Phone ring (4 Dec 2026).** On a touch phone (`LINE_RAIL_RING_QUERY`:
under 768px, coarse pointer, no reduced-motion request) with six or more
lines, `app/lib/lineRailRing.ts` turns the flat row into a ring the visitor
turns by swiping. It never turns by itself, apart from one entrance sweep
the first time it scrolls into view in a visit. The owner's rule for it:
the journal's cover ring drifts, this one moves only under a finger.

- **How the swipe works.** The swipe is the browser's own sideways scroll.
  `.line-rail__turn` becomes a scroll box over an empty track of snap stops
  (nine turns long), the 3D stage is pinned over it with `position: sticky`,
  and the script maps `scrollLeft` to the ring's angle. Momentum, snapping
  and tap-versus-swipe are therefore native, and every print stays a plain
  link. At rest the box returns to the middle turn (the same picture), so
  the ring has no end.
- **What the script adds.** The front print is 10% larger with a clay rule
  and a deeper shadow; prints turned away take less light and their picture
  slides inside the mount; a fast turn leans the hung prints and a damped
  spring swings them back; a row of ticks shows which line is in front.
  The script sets `--face`, `--side`, `--pop`, `--lean` and `--on`; the
  look is CSS in `LineRail.tsx`.
- **Cost of a frame.** Each custom property the script changes makes the
  browser restyle that element and everything inside it. So the script
  sets them on the prints that are drawn (five or six of eleven), leaves
  the prints at the back alone until they come round, and writes a tick
  only when its value changes. Keep it so: do not set a per-frame property
  on the list or on the band.
- **Proof before use.** The first release (#244) left an empty band on
  iPhones and was rolled back the same day (#247): the track's width was
  `max-content`, WebKit made it one screen wide, and the pinned stage
  scrolled away. Now the script sets the track's length in px
  (`--rail-track`), and before the ring is used it checks three things:
  the box scrolled to the middle turn, the stage is pinned at the box's
  left edge, and the front print is in the middle of the box. If one
  fails, the script removes the ring and the flat row stays.
- **Fallbacks.** The server markup is the flat row and the ring's wrappers
  are `display: contents` until the script adds `.is-ring`. No JavaScript,
  reduced motion, tablets, desktops and mouse pointers keep the flat row.
  The band reserves the ring's height under the same media query, so the
  page below does not jump when the ring starts.
- **Memory.** `sessionStorage` keeps the front print (`cm:line-rail:front`)
  for the way back from a line, and that the entrance has played
  (`cm:line-rail:met`).
- **Not checked by the tests.** Real touch behaviour (swipe, fling, tap,
  wrap-round) needs a browser with touch events. Check phone layout and
  scrolling in WebKit as well as Chromium (Playwright has both). The
  Windows build of Playwright's WebKit does not draw 3D depth, so the 3D
  look on iOS Safari still needs a real iPhone: the owner tries a preview
  link before a release.

## The collection so far

`app/lib/leadPrints.ts` lists the first work of every capsule of our own: the
founding capsules (`sequence === 1` in `data/original-art-catalog.json`), then
the first released print of each released studio collection in
`data/print-catalog.json`, plus `leadPrintsQuery()` (capsule tags AND
`product_type:"Art Prints"`, `LEAD_PRINTS_QUERY_FIRST` = 60) and
`LEAD_PRINT_HANDLES` for `buildOriginalArtProductMap`
(`app/lib/originalArt.ts`). `app/components/OriginalArtPreview.tsx` renders
the lead prints when compact and the fifteen founding prints otherwise. Since
the homepage cut (2026-10-23) no route renders the compact block or runs that
query; Shop All shows the full block, with the `BRAND.collection` copy, as its
empty-listing fallback. Tests: `scripts/leadPrints.node-test.mjs`.

## Shop All "Featured" order

With the default Featured sort, `loadWholeListing` in
`app/routes/collections.all.tsx` loads all studio and all museum products into
memory (20 × 100 cap each), then lists:

- One product of each line per round (`rotateByLine`,
  `app/lib/listingLines.ts`). `LINE_ORDER` starts throws, prints, mugs,
  nooks, cushions, clothing, pots, puzzles: the lines with room photos come
  early. `productLine` maps product types to lines.
- Within a line, the studio's own products first, then museum products in
  `sortMuseumProducts` order (`app/lib/museumListingOrder.ts`). Plant pots
  are the other way round, museum first, as on `/pastel-forms`.
- A line skips ahead when its next product carries an artwork shown in the
  last nine cards, so the first screen is not nine Great Waves.
- Until 2026-12-22 every museum product came after every studio one, which
  put the throws, cushions and mugs with room photos far down the page.

`pageByIndex` (`app/lib/listingPage.ts`) pages that array with `i.<index>`
cursors in the shape Hydrogen's `Pagination` expects; an unknown or stale
cursor throws `ListingCursorError`, and the route redirects to page one. The
count is exact (`totalCount` = list length). Explicit sorts keep Shopify's
order. Tests: `scripts/listingLines.node-test.mjs`,
`scripts/listingPage.node-test.mjs`.

Related: [Routes and pages](modules/routes-and-pages.md),
[Catalog and products](modules/catalog-and-products.md).
