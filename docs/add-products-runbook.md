# Adding prints — the runbook

One data file and one command from artwork to live verification. Nothing here needs a new module, a
route edit, or a one-off script. If a launch seems to need one, fix the
pipeline instead and update this page.

- **Data:** [data/print-catalog.json](../data/print-catalog.json) — the only file a launch edits by hand.
- **Command:** `npm run product -- <step> <collection>` ([scripts/product.mjs](../scripts/product.mjs)).
- **Storefront:** [app/lib/printCatalog.ts](../app/lib/printCatalog.ts) reads the same file; the shop filter, sellable list, sitemap gate and copy all derive from it.

`npm run product -- status` shows every print and its next step at any time.

## The launch, start to finish

| # | Step | What it does | Writes to |
| --- | --- | --- | --- |
| 0 | Edit the catalog | Add the collection and/or print entries (template below), `released: false` | repo |
| 1 | `prepare <collection>` | Source artwork → 1120×1400 WebP + 300 DPI JPEG per size; reports native PPI and crop | `public/images/product-art/<collection>/`, launch folder |
| 2 | `stage <collection> --apply` | Creates Shopify **Drafts** (tracked at 0 + DENY, pending tags); writes ids back to the catalog; proves no other product changed | Shopify, repo |
| 2b | `expand <collection> --apply` | For a size added to an already-released collection: creates the missing variants (tracked at 0 + DENY) on the live products, keeps every existing variant untouched, writes ids back | Shopify, repo |
| 3 | `handoff <collection>` | Prodigi checklist (SKU, provider SKU, print file, hash) as `.md` + `.csv` | launch folder |
| 4 | Map in Prodigi, then `mapped <collection> [--size 8x10] <print>=<channel product id> …` | Records each verified mapping | repo |
| 4a | `rooms <collection>` | Composites and checks four current room images per print; `--only a,b` leaves other prints untouched | `public/images/product-art-mockups/<collection>/` |
| 4b | `media <collection> --apply` | Checks room image hashes, then uploads four scenes to the **Draft** (or Active), keeps the flat image first, orders the gallery, refines copy/SEO; preserves product status | Shopify |
| 5 | `release <collection> --apply` | Untracks inventory, removes pending tags, activates, publishes, checks the Storefront API, then sets `released: true` | Shopify, repo |
| 6 | Commit → PR → owner merges → `verify <collection>` | Live checks: Storefront API price/availability, add to cart, PDP 200, sitemap, shop filter | launch folder |

`stage`, `expand`, `media` and `release` are dry runs without `--apply`. Every step is safe to
re-run; `--only a,b` limits any step to some prints, including `rooms`. Open the PR after step 2
so CI runs early — a staged print is invisible on the storefront until both
`released: true` is deployed **and** the product is Active and published.

Put the source artwork at `<launch folder>/<collection>/source/<print-slug>.png`
before step 1 (4:5 portrait; `.jpg`/`.tif` also accepted). The launch folder is
printed by `status`.

### Adding a size to a released collection

Add the variant to `collection.variants` (see the size table below). Each
released print keeps `releasedSizes` (the sizes a shopper can buy); the new
size is absent there until `release --apply` proves it on the Storefront API.
Then: `prepare` → `expand --apply` → `handoff` → map in Prodigi →
`mapped --size <size>` → `release --apply`. Between `expand` and `release` the
storefront shows the new size struck through as unavailable, with its price.

### Room scenes (four tailored images per print)

Each print carries `rooms`: four scenes in the order `living-room`, `bedroom`,
`study`, `wide-interior`, each with its own `alt`, a blank interior
`backgroundFile` under `scripts/assets/print-room-mockups/<collection>/`, and
a 4:5 `placement`. Run `npm run product -- rooms <collection> --only=<print-slug>`
after preparing its artwork and placing the four blank backgrounds. It composites
the exact flat artwork into every interior (1080×1350 JPEG under
`public/images/product-art-mockups/<collection>/` plus a hash manifest).
`status` shows `roomsReady`; `media` refuses missing or stale artwork,
backgrounds, or mockups before touching Shopify. It can finish the gallery
while the product is still Draft. Interiors are empty rooms: no art, text,
people or brands. The older `catalog:prints:room-mockups` command remains an
alias for regenerating a whole collection.

### Catalog entry template

```json
{
  "slug": "botanical-study",
  "title": "Botanical Study",
  "note": "One line shown beside the shop filter",
  "skuCode": "BS",
  "collectionCopy": "A Clara Mendes composition from the Botanical Study collection, …",
  "seoSuffix": "One sentence appended to every SEO description.",
  "publications": ["Clara Mendes", "Clara Mendes Headless"],
  "variants": [
    {"size": "8x10", "finish": "Unframed", "priceEUR": "29.99", "providerSku": "ART-FAP-EMA-8X10"}
  ],
  "prints": [
    {
      "slug": "fern-in-shade",
      "title": "Fern in Shade",
      "sequence": 1,
      "description": "One sentence; becomes the product description and SEO lead.",
      "alt": "Image alt text.",
      "palette": "Moss, ivory, charcoal",
      "rooms": [
        {"key": "living-room", "alt": "Specific living-room scene", "backgroundFile": "fern-living-room.png", "placement": {"left": 400, "top": 280, "width": 240, "height": 300}},
        {"key": "bedroom", "alt": "Specific bedroom scene", "backgroundFile": "fern-bedroom.png", "placement": {"left": 400, "top": 280, "width": 240, "height": 300}},
        {"key": "study", "alt": "Specific study scene", "backgroundFile": "fern-study.png", "placement": {"left": 400, "top": 280, "width": 240, "height": 300}},
        {"key": "wide-interior", "alt": "Specific wide interior scene", "backgroundFile": "fern-wide-interior.png", "placement": {"left": 400, "top": 280, "width": 240, "height": 300}}
      ],
      "released": false
    }
  ]
}
```

Derived, never typed: handle `fern-in-shade-art-print`, title `Fern in Shade Art
Print`, SKU `CM-BS-01-8X10`, image `/images/product-art/botanical-study/fern-in-shade.webp`.
Adding a print to an existing collection is just a new `prints` entry with the
next `sequence`.

Known sizes and their verified Prodigi SKUs (current prices for the originals):

| Size | Print file | Provider SKU | Price |
| --- | --- | --- | --- |
| `8x10` | 2400×3000 | `ART-FAP-EMA-8X10` (not `GLOBAL-FAP-8X10`) | €29.99 |
| `16x20` | 4800×6000 | `ART-FAP-EMA-16X20` | €39.99 |
| `20x24` | 6000×7200 | `GLOBAL-FAP-20X24` (metric 50×60 cm; 5:6, so a 4:5 source is cropped ~4%) | €49.99 |

## Museum prints and artist shops

Public-domain museum works use the same catalog and steps, plus a sourcing
step and two owner reviews. Brief: [artist-shops/brief.md](artist-shops/brief.md).

1. **Source:** `npm run museum -- search <artist> [--museum met|aic|cma]
   [--title|--anywhere] [--sizes]` lists candidates from The Met (default),
   the Art Institute of Chicago (`aic`, public-domain works) or the Cleveland
   Museum of Art (`cma`, CC0 works). Same-title rows may be different
   impressions; compare them.
   `npm run museum -- fetch <artwork id> --artist <artist id> [--short-title "…"]`
   takes `met-45434` (or a bare Met object id), `aic-8991` or
   `cma-1967.215` (Cleveland accession number). It records the work in
   [data/art-registry.json](../data/art-registry.json), commits the museum
   record under `data/museum-evidence/` (AIC and Cleveland: a fixed field
   list, so the checksum does not drift) and caches the original under
   `<launch folder>/museum/originals/` (re-fetchable on any PC, checked by
   sha256). The Minneapolis Institute of Art has no search here: fetch
   `mia-<object id>` (the number in `collections.artsmia.org/art/<id>`); its
   committed record is a fixed field list too, and its works are marked
   Public Domain (a mark, not a CC0 waiver). The artist must be registered first. `qualify` prints each size's
   bordered layout and the mug: ≥300 ppi qualifies; 150–299 needs an owner
   exception; <150 is omitted.
   - **AIC** caps images at 3000 px on the long side (`full`/`max` are
     refused), so the original is the served file and the museum's full
     resolution is kept beside it (`source.fullResolution`; `status` and
     `qualify` mark the work "capped"). A request never asks for more than
     the full resolution, and a file larger than it is refused as upscaled.
     Never stitch IIIF tiles to get round the cap. Requests carry
     `AIC-User-Agent` (without it Cloudflare answers 403) at one a second.
     The credit is AIC's requested form, "Artist. Title, Date. The Art
     Institute of Chicago".
   - **Cleveland** serves the full-resolution TIFF (`images.full`, e.g.
     9856×9998 for 1967.215, hundreds of MB); the gate is
     `share_license_status` CC0.
2. **Owner reviews (the owner runs these or explicitly asks for them):**
   `npm run museum -- review <artwork id> --rights cleared --by "<name>"`,
   the same with `--master` after the prepared files are checked, and
   `npm run museum -- approve-artist <artist id> --by "<name>"` once the
   biography, dates and curator's note are right. If the photograph shows
   museum mount tabs or pencilled numbers outside the sheet, the owner can
   have them trimmed off:
   `npm run museum -- trim <artwork id> --top <px> [--right|--bottom|--left <px>] --by "<name>"`
   (edge insets in original pixels, each at most 5% of the side; `--clear`
   removes it). Layout, `qualify` and `prepare` use the trimmed size, and a
   trim resets the master review. Measure the insets on full-resolution crops
   and stop at the paper edge; seals and marks on the paper stay.
   **Product crops.** Phone cases, card fronts, postcards and canvas are not
   the shape of the work, so they use a crop recorded in
   `data/museum-crops.json`: the printed block of the sheet (`area`) and, per
   shape, a centre and an optional zoom. The box is computed (largest box of
   the shape inside the area), and pixels are only cut, never generated.
   A work lists only the shapes its products use (new artists have no card
   or postcard). `npm run museum -- crops [--artwork <id> | --collection
   <slug>]` writes a review sheet per work and an overview per product to
   `<launchDir>/museum/crops/` (`crops/<slug>/` for a collection), with ppi
   and coverage. Each work records who chose its framings (`chosen`) and
   the owner's `approval`; a new work starts `{"approved": false}`, so an
   earlier approval never covers it, and release refuses its cropped
   products until the owner approves that work. Prints, framed prints and
   mugs keep the whole composition.
3. **Catalog:** a collection with `"kind": "museum"`; each print names its
   `artworkId` and `orientation` (the artwork's), and its four room
   placements are 5:4 for landscape paper. A print that does not qualify for
   every collection size lists the ones it is sold in, `"sizes": ["8x10"]`
   (in collection order; absent means all). Staging, handoff, mapping,
   release and verify then cover only those sizes, and a framed print needs
   its work at 16×20 because it reuses that print file. Museum collections
   never set `artistId`; studio collections may (their artist's shop then
   lists them).
4. **Then the usual steps.** `prepare` lays the whole artwork on white paper in
   its own orientation (no crop, no stretch) and writes the card image (the
   sheet on the soft background) plus `<print>.sheet.webp`, which `rooms`
   composites, and `<print>.sheet-small.webp` (560 px long side), which the
   artists index shows. `stage` writes museum copy (artist, full museum title, date,
   medium, credit, museum link, no-endorsement line) and tags
   `Museum Reproduction` + the artist's name, never `Clara Mendes Original`.
   `release` refuses a museum print until both owner reviews are cleared.
5. **Other products from the same works** (framed print, canvas, greeting
   card, postcard, tough phone case, mug): one hidden Draft per artwork per
   type, never variants of the live studio extension products. Prices and
   Prodigi SKUs per collection live in
   [data/art-product-catalog.json](../data/art-product-catalog.json)
   (`collections[].families`); its `products[]` are written by the pipeline.
   A family may be offered before its price is approved: leave `priceEUR`
   out and `prepare` builds and checks the files, while `stage` refuses.
   Once the price is added, re-run `prepare --family <f>`: it copies the
   price onto the entries not yet in Shopify, keeps their files, and only
   then checks the catalog.
   Each family has a ppi floor (canvas 140, framed 200, the rest 300). Only
   the owner can accept one work below it, by recording it in that family's
   `ppiExceptions` (`"<artwork id>": {"minPpi", "by", "at", "note"}`, never
   below 150). `prepare` then accepts that work at that floor, and release
   stops if the file falls below its floor again. Throw blankets are the
   exception to "never below 150": the owner accepts lower blanket files
   case by case (recorded exceptions run from 43 ppi).
   The same verbs take `--families` (every family the collection offers)
   or `--family <f>[,<f>]`:
   - `npm run product -- prepare <collection> --families [--only a,b]` adds
     the catalog entries and writes the files under
     `<launchDir>/<collection>/<family>/` (+ `web/` shopper previews,
     `families-plan.json`, `families-assets.json`): card 6117×2161 with the
     art on the front panel, postcard 4323×1559 with the art half, canvas
     16×20 at 150 dpi in the work's orientation, case 2000×2500 (Prodigi
     centre-crops per device), each cut from the approved crop; the framed
     print reuses the bordered 16×20 print file; the mug (`GLOBAL-MUG-W`,
     11 oz) is 2705×1122 at 300 dpi (229 × 95 mm) with the whole work on
     white twice, each fitted in a 100 × 85 mm panel centred at 57.25 and
     171.75 mm across, 47.5 mm down. Mugs have no shipping profile yet. It refuses a file below the
     family's accepted ppi or whose panel differs from its crop, and reuses
     current files byte for byte. The case preview needs the iPhone 16 Pro
     Prodigi template (found by checksum in any worktree's `output/`).
   - `stage <collection> --families` (dry run saves
     `stage-families-dry-run-<stamp>.json`), then `--apply`: Drafts tracked
     at 0 with DENY, pending tags, museum copy and credit, the family's
     product type and option (`Size`, or `Device` for cases), the preview as
     the image. Idempotent by handle; refuses non-Drafts. A Draft that
     exists already keeps everything but its text: when its description or
     SEO pair no longer says what the catalogue says (its file now comes
     from another scan, with another museum's credit), the dry run shows
     `update text` and `--apply` rewrites those fields only
     (`familyDraftCopyUpdate`). Any other difference still stops the step.
   - Before release, put the products in the right Shopify shipping
     profile (cards and postcards: Letter post; canvas, framed and cases:
     their own profiles); new products land in General.
   - `handoff <collection> --families` writes
     `prodigi-handoff-families.csv/.md` for the channel-mapped families;
     map each in Prodigi, then `mapped <collection> --family <f>
     <print>=<channel product id> …`. Cases are not channel-mapped: `mapped
     <collection> --family phone-case <print> …` copies the case file to
     `public/print-files/<collection>/<print>-phone-case.jpg` (commit it with
     the release PR); the `orders/paid` webhook sends that URL to Prodigi for
     released products only.
   - `status … --families`, `release … --family <f> [--apply]` (refuses
     until the reviews, approved crops, current files, ids and mapping are
     all in place) and `verify … --families` (staged handles 404; released
     ones sellable, in the sitemap, and case files deployed with their
     sha256). The artist shop lists released family products under Product
     type automatically.
   - **Supplied-file families** (hanger, acrylic and metal prints from
     Prodigi; mug, cushion, blanket and socks from Printful) take ready-made
     files
     from `<launchDir>/<suppliedFiles>/products/manifest.json` instead of
     cutting them. Each file's AI-fill log (`masters/assembly.json`) is copied
     whole into the catalog as `provenance`. `prepare` checks sha256, size,
     dpi and sRGB, reports a file below 150 ppi (mug 300) instead of refusing
     it, and renders the preview. Variants come from the family's
     `variantDefs`: hanger 2 sizes × black, white or oak frame (oak is
     Prodigi "Natural"), acrylic 3 sizes, metal 8 × 12 matte
     (`MOU-DI-20X30`, finish `matte`), cushion 18 or 22 in × cover or
     insert, mug 11 oz, blanket 50 × 60, socks M, L or XL. A square work
     whose files are landscape takes `suppliedLayout`.
   - A wide work's blanket file holds the work a quarter-turn anticlockwise
     (manifest `rotated_90`) so it fills the portrait print. Its preview
     turns it back: the blanket shown landscape, the art upright (blanket
     `previewRenderer` 2). A preview renderer change makes released products'
     assets stale: run `prepare <collection> --family <f>` in every
     collection that offers the family, then `media`.
   - **A pattern can run edge to edge (cover).** A painting's mug, cushion
     and blanket files keep the whole work on a plain off-white mount. A
     repeating pattern (a cloth, a wallpaper) looks wrong with bands of
     mount, so its files may fill the product instead. Build them with the
     script that lives with the files,
     `<launchDir>/<suppliedFiles>/scripts/build_supplied.py <repo>
     <originals> <out> <work ids> --cover=<work id>[,<work id>]`:
     - Each shape (square, blanket, mug band) is the largest centred crop
       of the work's printed `area` in the shape's ratio, with no mount; the
       mug gets one band, never two copies. Pixels are only cut, and the
       export to the product's size is the one resampling.
     - Where a centred crop cuts a bird or a row of flowers in half, give
       that shape its own box in `<launchDir>/<suppliedFiles>/cover-boxes.json`:
       `{"<work id>": {"square" | "blanket" | "mug": {left, top, right,
       bottom}}}`, fractions of the original less its trim (the convention
       of the area). A box must lie inside the area and have the shape's
       ratio within 0.5%; inside that limit the build trims it to the exact
       ratio, outside it the build stops before writing anything.
     - Record the `area` in `data/museum-crops.json` first, and make it
       tight: with no mount, a selvedge, a maker's line or a strip of
       backdrop left inside it prints at the product's edge.
     - What is recorded: the files' own log says `fit: "cover"`, the crop
       box in the original's pixels and, for a boxed shape, the box as given
       and as used; `prepare` copies the log into the catalog as the file's
       `provenance`. `spec.json` in the files' folder also keeps the source
       pixels per printed inch of every product, which the build prints. A
       cover crop uses fewer source pixels than the mount layout: a small
       original can fall below a floor it met on a mount (the owner's
       `ppiExceptions` then decide, as for any supplied file).
     - Copy follows the files, not a setting. A product whose files all say
       `fit: "cover"` (`isCoverProduct` in `app/lib/artProductCatalog.ts`)
       says "The pattern runs edge to edge across the print … cropped to
       the part of the cloth or wallpaper sheet that fits the product"
       where the others say a plain margin was added, and its mug says "A
       band of the pattern printed round the mug" where the others say the
       whole work is printed on it. The browser's copy of the catalog has
       no file records and carries the same fact as `fit`
       (`artProductCatalogForBrowser`). A Draft's description is written
       once, when `stage --apply` creates it: build and `prepare` first.
     - A blanket file that stays over the upload limit at JPEG quality 80
       (the build says so) is exported again with
       `--export-only --min-quality=<NN>`.
   - **Socks show a detail of the work** (family `socks`, Printful 186
     Black Foot Sublimated Socks, one price key `pair`). One 700 × 1200 file
     at 150 dpi, placement `default`, the same file for M (EU 38–41),
     L (EU 42–45) and XL (EU 46–49). Printful prints it along the leg of
     both socks, not mirrored; about the top 92% of the file shows on the
     leg and the foot is black. So the file is a tall cut from the middle of
     the work, never the whole work:
     - Build with the script that lives with the files,
       `<launchDir>/museum/socks/build_socks.py <repo> <launch dir>
       <work ids | all> [--apply]`. Each work has its box in
       `sock-boxes.json` beside it (`cx`, `cy`, `zoom`, the convention of
       `data/museum-crops.json`): the largest 7:12 box inside the work's
       printed `area`, tightened by `zoom`. Pixels are only cut. Without
       `--apply` it writes the file and prints the source pixels per inch;
       with it, it adds the file's row to the collection's
       `products/manifest.json` and its log (`fit: "cover"`, the crop box in
       the original's pixels) to `masters/assembly.json`. A later
       `build_supplied.py` run for the same work drops its socks row: run
       `build_socks.py` again.
     - Choose the box on Printful's own picture, not on the flat file: the
       mockup generator (product 186, placement `default`, the file at
       700 × 1200 in a 700 × 1200 area) shows what lands on the leg.
       `<launchDir>/museum/socks/mockups.mjs` fetches the views.
     - **The owner approves each detail.** A work's reviews and crop
       approval were given for other shapes, so they do not cover a new
       cut. A family with `detail: true` (`FAMILY_SPECS`) is released only
       when the collection's `families.socks.detailApprovals` holds
       `"<artwork id>": {"by", "at", "note", "sha256"}` and `sha256` is the
       file the product prints. A rebuilt file needs a new approval.
     - The copy says so: "The print shows a detail of the work: a part of
       the image chosen for this product, cut from it and not redrawn or
       filled in."
     - The second gallery image is Printful's "Men's" / "Left" view of the
       product's own file, cut to 4:5 (the gallery shows every image 4:5,
       so a square view would lose a heel).
     - Shipping fee: socks are in the `light` group
       (`printfulShippingGroup`). Printful's app files them in its profile
       `#PF-FRG1042`, whose flat rate in every zone equals `#PF-FRG42`, the
       profile of the other light pieces (read in Shopify Admin on
       2026-12-04). After the first release run `npm run shipping-fees`: it
       quotes the socks at checkout and stops if they left the group.
     - **Feeds need each work's colours.** Socks are in the Printful
       feeds (line `socks` in `merchantFeed.ts`). Google lists a sock as
       clothing and asks for a colour, and a sock has no colour option, so
       record the colours in the collection's
       `families.socks.feedColours`: `"<artwork id>": "Black/Beige/Blue"`,
       the main colour first (the foot is black), at most three colour
       names, never "multicolor" (Google refuses it). A sock without them
       stays out of the feeds, and `scripts/artSocks.node-test.mjs` fails
       for a sock on sale without them.
   - **Jigsaw puzzles come from a third supplier, Cloudprinter** (family
     `puzzle`, route `cloudprinter`, product type "Jigsaw Puzzles", handle
     `<print>-jigsaw-puzzle`, SKU `CM-<code>-<nn>-PUZZLE1000`). One variant,
     option `Pieces` = "1000 pieces", price key `1000`. Every fact lives in
     `PUZZLE_1000` (`app/lib/artProductCatalog.ts`): 680 × 480 mm finished,
     1.9 mm board, printed box 373 × 273 × 56 mm, Cloudprinter product
     `puzzle_680x480_mm_1000_pieces` with two options, box
     `puzzle_box_printed_373x273x56_mm` and material `puzzle_cardboard`
     (the variant's `providerSku` and `providerAttributes.box` /
     `.material`; every order sends both). `printedIn` and the delivery
     windows are provisional.
     - **The file.** One landscape file per work, the same for every work:
       the 690 × 490 mm page (5 mm bleed a side) at 300 dpi, 8150 × 5787 px,
       3-channel sRGB JPEG with its dpi set. A manifest row (`product`
       `puzzle-1000`, `sku` starting `Cloudprinter` and naming
       `puzzle_680x480_mm_1000_pieces`) and an AI-fill log entry
       (`block_identical: true`) in the collection's `suppliedFiles` folder,
       as for every supplied family. The fulfilment work turns this file
       into the PDF/X-4 Cloudprinter prints. The file is a crop of the
       museum original, resampled: nothing is drawn or filled. One
       exception, for a work whose own edge carries something a cut 5 mm
       inside it would damage (Wheatstacks: Monet's signature runs to the
       bottom edge of the canvas): the painting's edge lies ON the cut
       line and the 5 mm of bleed beyond it, which the die cuts away,
       mirrors the last 5 mm. No mirrored pixel lies inside the cut. The
       build log names it (`edge_on_cut`), the installer then compares the
       crop with the rows that hold the painting and the bleed rows with
       their mirror, and the file's log in the catalogue says so in its
       `note`. The JPEG is 4:4:4 at a quality pinned per work in the
       build script (never below 80, at most 95), so a rebuild gives the
       same JPEG, and the catalogue's log records it
       (`puzzle.jpeg_quality`). The pinned values were found on 8 Dec
       2026 as the highest that kept the print PDF under 19.5 MB with a
       stand-in output-intent profile. The final PDFs (output intent
       FOGRA39, profile "ISO Coated v2 (ECI)" from eci.org, which is
       larger) are 14.2 to 20.0 MB: four of them are over 19.5 MB and
       Irises is 20,024,900 bytes. Shopify Files (generic files up to
       "20 MB") took all five on 8 Dec 2026, Irises too. The box takes
       its own file: one sheet of 521 × 421 mm by Cloudprinter's template
       (lid 373 × 273, four sides of 56, folded edges of 15 and 3 mm of
       bleed on every side, corners die-cut), sent as API file type
       `box` (`CLOUDPRINTER_BOX_FILE_TYPE`; the API refuses the order
       without it, seen 8 Dec 2026). **Cloudprinter prints nothing of its
       own on the box** (its written answer, 8 Dec 2026): our box file
       must carry the full postal address of the company that markets the
       puzzle (not a PO box) and a barcode of the order's unique
       reference, the one sent with the API order. So every order has its
       own box file, and the hosted box sheet is a **template**
       (`<slug>-puzzle-1000-box-template.pdf`): the artwork, the address
       and the other fixed lines are drawn on it, and its last object is
       the **order block**, a content stream of a fixed length that holds
       only the marker line
       `% CM-ORDER-BLOCK 1 zone=<x>,<y>,<w>,<h> length=<bytes>` and
       spaces. The zone (points, from the page's lower left) is where
       the barcode goes; leave it white, at least 100 mm wide. An order's
       file is the template with those bytes replaced by the bars of the
       reference (Code 128, 100% black vector rectangles, module 0.25 to
       0.33 mm, quiet zones kept); nothing else in the file changes
       (`app/lib/puzzle/boxOrderFile.ts`). The storefront serves it to
       Cloudprinter at `/api/puzzle-box/<SKU>/<reference>.pdf`
       (`app/lib/puzzle/boxOrderRoute.server.ts`); the order line names
       that address and the file's md5, worked out from the catalogue's
       record without a download. To see or hand-place one order's box
       file: `node scripts/puzzle-box-order-file.mjs <template.pdf>
       <reference> [<out.pdf>]`. The sheets of 8 Dec 2026
       (`<slug>-puzzle-1000-box.pdf`, no address, no barcode) are still
       on Shopify Files and must not be sent. Cloudprinter also said:
       production is routed per order, so state no fixed country of
       printing; the board is 1.9 mm, printed on one side, and the colour
       of its back is not specified and may vary, so show and promise no
       back colour. The preview shows the file less its bleed,
       flat on linen. The row, its log and the file are written by
       `museum/puzzles/install_puzzles.py <repo> <launch dir> <slugs|all>
       [--apply]` in the launch folder (dry by default; it touches only the
       `puzzle-1000` rows and `<id>/puzzle` logs, backs up both files first,
       and can be run again after a crop changes). Then
       `prepare <collection> --family puzzle --only <slugs>`: without
       `--only`, `prepare` adds a puzzle for every print of the collection
       and fails on their missing files.
     - **A puzzle file from another scan of the work** (`sourceScans`). When
       the print's scan is too small for the page and another museum holds
       a larger scan of the same work, fetch that scan (`npm run museum --
       fetch`) and record it in the collection:
       `families.puzzle.sourceScans[<the print's artwork id>]`
       `{artworkId: <the scan's id>, note}`. The product stays its print's
       (`artworkId`: where the shop lists it, and the key of its
       `detailApprovals` and `ppiExceptions`). What follows the scan
       (`productScanId`): the folder its file, manifest row and log are
       filed under (`install_puzzles.py` and `prepare` both read the
       record), the file's source signature, the registry reviews that gate
       the release (the scan's own rights review and master review: the
       print's cleared reviews do not cover it), and the museum record and
       credit in the Shopify text and on the page. The scan must be a
       fetched work of the same artist. Only for a family printed from
       supplied files that the owner approves one by one (`fileApproval`):
       today the puzzle. The shop's listing picture stays the print's web
       image. First use, 9 Dec 2026: the Great Wave puzzle, from
       `mia-8747` (9,568 px wide, 324 ppi on the page) in place of
       `met-39799` (3,867 px, 132 ppi).
     - **The copy** says "Printed in: The EU, to order, and sent tracked to
       addresses in the EU" (never "made in"; the country may be named,
       in `PUZZLE_1000.printedIn`, once Cloudprinter confirms it in
       writing) and "For adults; not a toy." (over
       500 pieces a puzzle is not a toy: Directive 2009/48/EC, Annex I,
       point 8). Its reproduction sentence is its own
       (`ownReproduction`): the work fitted to the puzzle's shape.
     - **Price.** EUR 39.99, approved by the owner on 2026-12-08 ("Yes,
       approve both"): `families.puzzle.prices` `{"1000": "39.99"}` in
       both collections, and each variant's `priceEUR`. A family with only
       `proposedPrices` stages nothing.
     - **Shipping.** Cloudprinter charges per country. The page's fee
       sentence (in its Shipping section; the line by the price went from
       every product page on 9 Dec 2026) and the feeds read one table,
       `PUZZLE_SHIPPING_FEES` in
       `app/lib/puzzleShipping.ts`: EU-27 country code → what checkout
       charges for one puzzle, EUR with VAT. The owner approved it on
       2026-12-08: 7.49 (DE, AT, BE, NL, LU), 9.99 (FR, ES, IT), 15.49
       (BG), 12.49 (the other 18). Until it holds all 27 EU countries no
       puzzle is released (`familyReleaseIssues`). A country without a row
       gets no fee sentence and no feed `shipping` value (Slovenia never has
       one: Google does not list it). A full table is not proof checkout
       charges it. Once the Drafts exist, put the six puzzle variants in
       their own Shopify shipping profile with these rates, read the saved
       profile back in the admin, and record that read as
       `families.puzzle.shippingProfile` `{confirmedAt, by, note}` in each
       collection (the note names the profile, its id, the rate, the zones
       with their countries and amounts). It is a fact, not an owner
       decision. Without it no puzzle is released. A Draft cannot be
       quoted (it is not in the Storefront API, and the admin's draft-order
       picker does not list Drafts), so what checkout really charges is
       quoted by `verify --families` after release: one cart per distinct
       fee (`puzzleFeeProbes`: AT 7.49, ES 9.99, CY 12.49, BG 15.49), every
       released puzzle in AT, carts 20 s apart. A probe country whose
       addresses carry a province is quoted with a city, province and
       post code (`quoteAddress`): from the country alone Shopify gave
       no delivery option for Spain, Italy, Portugal, Ireland and
       Romania (9 Dec 2026), and the profile's rate with a province.
       The probes are euro countries; a market with its own currency is
       charged in it (Romania was quoted RON 69.00 that day, where the
       table says EUR 12.49). Passed 33 of 33 on 9 Dec 2026, after the
       release of the five. Done 2026-12-08: profile
       "Jigsaw puzzles — Cloudprinter" (DeliveryProfile 151571202382), rate
       "Tracked delivery". If `verify`'s quote fails right after a
       release, put the puzzles back to Draft until the profile is fixed.
       Production and dispatch windows are
       `CLOUDPRINTER_*` in `app/lib/storefrontBasics.ts` (provisional).
     - **Mapping.** `handoff` writes `cloudprinter-handoff-*.csv` (SKU,
       product, options, file). Make each print PDF from the current file,
       upload it where Cloudprinter fetches it, and write a local mapping
       file outside the repo (format in `cloudprinterMappingPlan`,
       `scripts/lib/art-product-pipeline.mjs`): per product (handle or
       SKU) `printFile` = `{path, md5}` (path under
       `CLOUDPRINTER_FILES_BASE` or a full https URL; the md5 may be left
       out) and the box file `boxFile` = `{path, md5}` (each work has its
       own box template; the md5 may be left out). A printed box needs its
       file: `"none-needed"` is refused for it, as Cloudprinter refuses
       the order. Put a local copy of every uploaded print PDF and box
       template in one folder, each named as the basename of its path. Then
       `npm run product -- mapped <collection> --family puzzle --cloudprinter <file> --print-dir <folder>`
       opens each local print PDF, requires one page holding exactly one
       JPEG image, and compares its decoded pixels with the product's
       prepared file (identical size and pixels). Each local box PDF must
       be one page of the box option's sheet (521 × 421 mm,
       `CLOUDPRINTER_BOX_SHEETS_MM`) and a template: the step reads its
       order block (offset, length, zone, the md5 state up to it and the
       bytes after it) and records it as `boxFile.orderBlock`, never from
       the mapping file. A sheet without the block is refused. What is
       drawn on the sheet is the owner's to approve, not this step's. The
       step computes both md5s itself (a
       different md5 in the mapping file is refused) and prints what it
       would record; add `--apply` to write
       `data/art-product-catalog.json`. It refuses everything if any PDF
       fails a check (one line per product), if `--print-dir` is missing,
       or if any mapping fails the `orders/paid` webhook's own check
       (`cloudprinterMappingIssues`). The webhook finds a paid line
       by its SKU in the catalogue and sends exactly that mapping, with
       the order's own box file. The mapping must be deployed before an
       order can be sent: the route that serves the box file reads the
       deployed catalogue. A changed box template needs a new upload under
       a new name and a new `mapped` run; the route refuses a hosted file
       that is not the mapped one (`puzzle-box NEEDS ATTENTION` in the
       Oxygen log). In
       Shopify, the Prodigi fulfil switch stays off on every puzzle.
       Before placing any puzzle order by hand (after a NEEDS ATTENTION
       line), search the Cloudprinter dashboard for its reference
       `shopify-<order id>` first: if it is there, it is placed already.
     - **Release gates (no sample order: the first paid order is the first
       print).** Do not release a puzzle until every one is done and
       recorded:
       1. The box. Known from the API itself (8 Dec 2026): the printed
          box needs its own file, sent as type `box`. Known from
          Cloudprinter in writing (8 Dec 2026): the marketer's postal
          address and the order barcode must be in our file. So the box
          file is a template with an order block (above), and the code
          gate holds a puzzle whose box file has none
          (`cloudprinterMappingIssues`). The owner approves each work's
          box template and the address on it (no code checks this
          approval: record it in the log, with the template's md5); a
          changed sheet needs a new approval. Done on 9 Dec 2026 for the
          five Museum Masterpieces templates, with the name and address
          on them ("Yes, approve five"); hosted and mapped the same day.
          The five sheets approved on 8 Dec 2026 carry neither the
          address nor the barcode and are superseded. The Great Wave's
          template was approved, hosted and mapped on 9 Dec 2026 (item
          8). Cloudprinter recommends one
          paid Live sample before launch. The owner decided against it
          on 9 Dec 2026 ("No sample"): the first paid order is the first
          print and the first printed box.
       2. Cloudprinter invoice details (company, VAT ID) and payment method
          set; account name (the label's sender) set. Read in the
          dashboard on 9 Dec 2026: the invoice address is complete, a
          card is on file with the state "Payment method active", the
          plan is Starter, the account name is Clara Mendes. Open: the
          VAT ID (whether Cloudprinter needs one for Live orders is not
          known). Cloudprinter charges the card by itself for each
          order: if the bank refuses a charge, the order waits until
          the owner pays (Finance > Payments & plans > Instant payment
          adds to the balance that orders are paid from).
       3. Live API key created and in Oxygen (`CLOUDPRINTER_API_KEY`), with
          `CLOUDPRINTER_FILES_BASE` and `CLOUDPRINTER_FALLBACK_PHONE`; the
          sandbox order check passed first
          (`docs/llm-wiki/modules/fulfillment.md`; passed on 8 Dec 2026,
          first with a stand-in box file, then through the script with
          the mapping of that day: Irises, its hosted print PDF and box
          sheet). Run again on 9 Dec 2026, after the mapping of that
          day (box templates) was deployed: `--run` fetches the order's
          box file from the storefront first and sends nothing unless
          its md5 is the order line's; it passed, and Cloudprinter's
          dashboard lists both files as Verified. On 9 Dec 2026 the
          owner created a second API interface, "Clara Mendes Live"
          (mode Live); the first one stays in mode Sandbox, and its
          key is the local test key. He saved `CLOUDPRINTER_API_KEY`
          (secret) and `CLOUDPRINTER_FALLBACK_PHONE` in Oxygen, for
          Production only, and Oxygen redeployed Production after
          each. `CLOUDPRINTER_FILES_BASE` is not set and not needed:
          the mapped paths are full URLs. Checked by name only: that
          the saved value is the Live key shows on the first Live
          order (a refused key gives a NEEDS ATTENTION line, and the
          order is placed by hand).
       4. Print files uploaded, each local copy compared with its prepared
          file and its md5 recorded with
          `mapped --cloudprinter <file> --print-dir <folder> --apply`.
          Done on 8 Dec 2026 for the five Museum Masterpieces puzzles,
          print PDF and box sheet each. Done again on 9 Dec 2026 for
          the five with their box templates (gate 1); the print PDFs
          did not change. Done on 9 Dec 2026 for the Great Wave (item
          8). A print PDF is about 20 MB: the owner drags it into
          Shopify Files himself.
       5. Fee table (`PUZZLE_SHIPPING_FEES`, all 27 EU countries; filled
          2026-12-08) held by the puzzles' Shopify shipping profile, the
          read recorded as `families.puzzle.shippingProfile` (checked by
          `familyReleaseIssues`; recorded 2026-12-08). After release,
          `verify`'s cart quotes must pass.
       6. Owner price approval (`prices`): done 2026-12-08, EUR 39.99.
       7. The owner's approval of each puzzle file. A puzzle page is a new
          cut of the work in the page's ratio, placed per work, so neither
          the work's crop approval nor a `suppliedApprovals` entry (given
          for other families' files) counts. The family's `fileApproval`
          flag makes release need `families.puzzle.detailApprovals[<artwork
          id>]` `{at, by, note, sha256}` naming the sha256 of the current
          file, as the socks' details do; a rebuilt file needs a new one.
          Approve only final files. Wheatstacks was rebuilt on 8 Dec
          2026 (its cut went through the bottoms of the signature's
          letters; the painting's bottom edge is now on the cut line), so
          its approval must name the new file. On 8 Dec 2026, on the
          owner's word, the five files whose print PDF was over 20 MB
          (all but the Great Wave) were re-encoded to fit: JPEG quality
          93 The Night Café, 91 Roses in a Vase, 86 Wheatstacks, 83
          Irises and Strawberry Thief (before: 95), same crop and
          pixel size. The owner approved those five files the same
          day (recorded in `museum-masterpieces`,
          `families.puzzle.detailApprovals`, each naming its file's
          sha256); they were judged on screen, with no printed sample.
          Rebuilding the print PDF with a pinned quality keeps the
          JPEG and the approval; any other change to a file needs a
          new approval. The Great Wave's file: item 8.
       8. The Great Wave (`CM-FW-01-PUZZLE1000`): its first file, from
          the Met scan, gave 132.1 ppi, below the family's 150 floor. On
          9 Dec 2026 the file was rebuilt from the Minneapolis Institute
          of Art's scan (`mia-8747`, `sourceScans`): 324.3 ppi, no
          enlargement, no ppi exception needed. The same day the owner
          cleared the rights review and the master review of `mia-8747`
          and approved the new file (`detailApprovals` in
          `floating-world`, keyed `met-39799`, naming its sha256) and
          its box sheet: "Yes, approve all". The same day both files
          went to Shopify Files (each hosted file fetched back and
          compared with the local one by md5) and the mapping was
          recorded with `mapped floating-world --family puzzle
          --cloudprinter <file> --print-dir <folder> --apply` ("Yes,
          upload and map"). Then, still on 9 Dec: the Draft's text
          rewritten by `stage --apply`, the three photos made from the
          new file and approved, `media --apply`, the old preview (made
          from the Met scan) removed from the product in the admin, and
          `release --apply` after publishing by hand to Clara Mendes and
          Clara Mendes Headless ("Yes, release it"). Released, and
          checked on the live site the same day: `verify floating-world
          --family puzzle` 9 of 9.
       9. The delivery window (`CLOUDPRINTER_*` windows) and "Printed in
          the EU" are provisional until the first orders: re-check both
          against the first orders' real dates and Cloudprinter's written
          answer.
     - **Feeds.** Line `puzzle` in `merchantFeed.ts`, in the second EUR
       feed (the quoted-fee feed, `feeds.google-merchant-printful`), rows
       only for puzzles on sale: "Jigsaw Puzzle, <work> by <artist>, 1000
       pieces", Google category 2618 "Toys & Games > Puzzles > Jigsaw
       Puzzles", product type `Puzzles > <artist>`, material `Cardboard`,
       age group `adult`, `identifier_exists` `no`. Not in the USD feeds.
     - On the homepage rail since 9 Dec 2026: the Puzzles print, after
       Socks, opens the shop filtered to Jigsaw Puzzles and shows while a
       puzzle is on sale (`app/lib/lineRail.ts`).
     - **Photos.** A puzzle's gallery is its preview, then three photos
       in its photos folder (see `media` below): `01-assembled.jpg` (the
       finished puzzle on a table), `02-pieces.jpg` (a finished corner
       with loose pieces) and `03-scale.jpg` (a size diagram). The printed
       surface in each is the print file's own pixels; the table is a
       generated plate; the cut lines are drawn by the build, because
       Cloudprinter publishes no cut pattern. So each alt text ends with
       "illustration", and a photo shows only what is known: no piece
       turned over (the back's colour is "not specified and may vary",
       Cloudprinter, 8 Dec 2026), no piece size, no box. The owner
       approves the set before `media --apply`. Replace the photos with
       photos of a real puzzle when one is at hand (no sample is
       ordered: the owner, 9 Dec 2026).
   - **Plant pots are Prodigi's PLANT-POT, the Pastel Forms pot** (family
     `plant-pot`, route `channel`, product type "Plant Pots", handle
     `<print>-plant-pot`, SKU `CM-<code>-<nn>-POT`, one variant
     "9 × 10.2 cm", price key `pot`). Museum Masterpieces offers it at
     EUR 29.99, the Pastel pots' price. Added 10 Dec 2026. On 11 Dec twelve
     pots from the museum pots fleet were staged as Drafts (sequences 21–32:
     botanical, rimpa and pattern themes); none is on sale.
     - The file is Prodigi's template: 2291 × 1287 px at 300 dpi
       (194 × 109 mm), 33 px bleed a side. The 2225 × 1221 px trim wraps the
       pot once below the rim: the middle of the file faces the front, the
       left and right edges meet at the back, and the band widens towards
       the rim. Geometry, safe zone and box format:
       `pots-2026-12/builder/POT-SPEC.md` (outside the repo).
     - Build with `<launchDir>/museum/pots/build_pots.py <repo> <launch dir>
       <work ids | all> [--apply] [--merge=<theme boxes.json>]
       [--handoff=<HANDOFF.json>]`. Each work has its box in
       `pot-boxes.json` beside it, in fractions of the original:
       `"fit": "cover"` (a 1.78:1 cut of the work; pixels are only cut) or
       `"fit": "tile"` (a pattern repeat set side by side `across` times;
       the repeats fill the trim, so the join at the back is seamless).
       Without `--apply` it writes to `pots/out/` with a contact sheet; with
       it, the file goes to `products/<id>/<id>-plant-pot.jpg` in the
       collection's supplied folder, its row (`sku` `PLANT-POT`) to
       `products/manifest.json` and its log (`<id>/pot`) to
       `masters/assembly.json`. `--handoff` compares each file with the
       wrap preview the owner saw and stops on a difference.
     - **The owner approves each file** (`fileApproval`): the collection's
       `families.plant-pot.detailApprovals` holds
       `"<artwork id>": {"by", "at", "note", "sha256"}` naming the file the
       product prints. The work's crop approval does not cover the band; a
       rebuilt file needs a new approval.
     - The preview is the pot seen from the front: the trim wrapped round
       the tapered body, shaded, with the rim drawn (`potPreview` in
       `scripts/lib/art-product-assets.mjs`).
     - Prodigi: map each variant as the Pastel pots
       ([pastel-plant-pots.md](pastel-plant-pots.md)): SKU `PLANT-POT`, the
       processed file, scale 100%, position 0/0, rotation 0, Standard
       shipping, fulfilled automatically.
     - Shipping: sent from the UK by untracked post. Each pot goes into the
       Shopify profile "Pastel Forms plant pots" (147873595726), not "Free
       EU shipping – artist products"; read the profile in Admin before the
       first release. The page gives the UK post and import wording
       (`isPlantPot`).
     - Feeds: line `pot` (the Pastel pots' fixed rates) in the main feed,
       rows only for pots on sale: "Ceramic Plant Pot, <work> by <artist> —
       9 × 10.2 cm", Google category "Home & Garden > Lawn & Garden >
       Gardening > Pots & Planters", material `Glossy ceramic`.
     - Copy: a `cover` file says the pot shows "a part of the work cut to
       the pot’s wide band"; a `tile` file says "one repeat of the pattern
       ... is set side by side" (`familyReproduction`). A curator's note of
       an artist sold only as pots ends "Plant pots show a band of the (or
       each) work, wrapped all the way round."
     - Scene: the theme's approved ChatGPT photo (1120 × 1400 JPEG) goes to
       `<launch>/<collection>/plant-pot/scene/<handle>.jpg` with a `.json`
       record (sha256, chat, the owner's words); its alt ends "holding a
       plant, in a room".
     - No sample: the first paid order is the physical check of the wrap.
   - `media <collection> --family <f> [--apply]` brings staged and released
     galleries up to date: the current preview first, the scene second when
     `<launch>/<collection>/<family>/scene/<handle>.jpg` exists (a Printful
     photo template holding the print file, or a Codex photo made to
     [art-and-words-product-photos.md](art-and-words-product-photos.md),
     words letter-perfect), then the product's own photos when the folder
     `<launch>/<collection>/<family>/photos/<handle>/` exists (its JPEGs in
     file-name order, `01-assembled.jpg`, `02-pieces.jpg`, ...; each is
     4:5 and at least 1600 x 2000, and `alt.json` in the folder gives each
     file's alt text, or the step stops), then every image the product
     already had, in order. Images are matched by pixels; it only adds and
     reorders (the owner deletes outdated images in the admin). A photo
     that changed is added as a new image; its old upload stays for the
     owner to delete.
   - Prodigi maps these per variant: each size prints its own file (the
     metal print reuses the 8 × 12 acrylic file). In the dashboard: Choose
     product, search the SKU, set Frame colour or Finish, Select, Add image
     (pick the processed copy, never a `-1×-1 px` duplicate), Save, and set
     the product's Shipping to Standard. Acrylic print areas include about
     5 mm bleed, so Prodigi's cover fill trims about 2% per edge (rated
     Good). New products arrive with "Fulfil this item with Prodigi" on:
     switch it off on every Printful-route product.
   - Printful families go through the store's Printful app, with the owner's
     private token in `.env.printful.local` (`PRINTFUL_API_TOKEN`).
     `printful <collection> --family <f>` reads each product as Printful
     lists it and prints the plan; `--apply` adds each file to the Printful
     file library once (temporary staged-upload URL, md5 checked, ids kept in
     `<launch>/museum/printful-files.json`), syncs every variant to its
     Printful variant and placements, and writes
     `printful-readback-<family>-<stamp>.json`. A file over 20 MB is added in
     the Printful file library by hand and passed as `--files <json>`
     (`{"<file name>": <id>}`). Then `mapped <collection> --family <f>
     --printful <readback.json>` records the sync ids, only when every
     placement's file in Printful has the local file's md5 (file name and
     pixel size stand in only where Printful gives no hash). `handoff` writes
     `printful-handoff-<suffix>.csv/.md` for a check by eye.
   - Supplied-file products need the "Free EU shipping – artist products"
     shipping profile; the app token cannot set it, so the owner moves them
     in Admin.
6. **Editions** (a second product of a work already sold, with words set on
   the work: Art & Words). Never edit the plain product; add a collection:
   - `data/print-catalog.json`: `"kind": "museum"`, `"edition": "<slug>"`,
     its own `skuCode`, `"variants": []`, and one print per work with the
     work's `artworkId` and orientation, a new slug (`<work>-quote` gives
     `<work>-quote-blanket`), `"rooms": []` and `"released": false`. The
     print only carries the family product: every print verb refuses an
     edition collection, and the title gains the collection's
     (`<Work> Throw Blanket, Art & Words`).
   - `data/art-product-catalog.json`: the family and its price (the plain
     product's, until the owner sets another), `suppliedFiles`, and per work
     an `editionFiles` record: `base` (the plain product's handle, file key
     and that file's sha256), `quote`, `credit`, `brand`, `font` (name and
     the font file's sha256) and `textBoxes` (`[left, top, right, bottom]`
     print-file pixels of every block of lettering). They are part of the
     asset signature, so changing any of them makes the files stale and the
     Printful mapping unverified.
   - Owner records of its own, never copied from the plain collection:
     `suppliedApprovals[<artwork>]` with the `sha256` of the edition file he
     approved (a crop approval or an approval of another file does not
     count), and `ppiExceptions` where the base file is below 150 ppi.
   - Files: `<launch>/<suppliedFiles>/products/<work>/<file>` and
     `products/manifest.json` (rows as for supplied files, `rotated_90` as
     the base file's; no `masters/assembly.json`).
     `prepare <collection> --family <f>` checks each file against its base
     file: both decoded, compared in 32 px cells; cells outside the text
     boxes (grown by 16 px) may differ by at most 1.0 of 255 on average
     (JPEG re-encoding measures 0.11–0.29), and every box must hold a cell
     of at least 16 (`EDITION_CHECK` in `app/lib/artProductCatalog.ts`).
     A failed check stops `prepare`; the result is recorded as the file's
     `provenance.edition`. Then the usual `stage`, `printful`, `mapped`,
     `release` steps with `--family <f>`.

The artist shop (`/artists/<slug>`), the artists index, the Artists nav link,
search matches and sitemap entries appear automatically once an approved
artist has a released print that is Active and published. Nothing else is
edited by hand. Prodigi must still be checked for landscape files (the
museum sheet for 8 × 10 is 3000 × 2400) when mapping.

### Retiring a family

When the owner takes a product type off sale in a collection, the catalogue
records it and the storefront follows. Nothing is deleted: the products keep
their `released` flag, Shopify ids, mappings and files. First use, 2 December
2026 (owner: "Archive all 81"): hanger, acrylic and metal prints in Floating
World and Line and Colour, and greeting cards and postcards in Floating World.

1. **Data (one change).** Add a `retired` record to the family's entry in the
   collection (`collections[].families.<family>` in
   [data/art-product-catalog.json](../data/art-product-catalog.json)):
   `"retired": {"at": "YYYY-MM-DD", "by": "<owner>", "note": "<the owner's words>"}`.
   Only the owner decides it; the note quotes him. The validator refuses a
   record without all three.
2. **What follows by itself.** The family's products are not on sale
   (`isArtProductOnSale` in `app/lib/artProductCatalog.ts`), whatever their own
   `released` says. They leave the shop page and its Product type filter (no
   empty tab is left), the artist shops and their type filter, "Pair with",
   search, the gift page, the sitemap, `llms.txt` and the Merchant Center and
   Meta feeds, also while Shopify still publishes them. The page of each
   product that was on sale answers 301 (`app/lib/retiredProducts.ts`): to the
   art print of the same artwork when that print is released, otherwise to the
   artist's shop, otherwise to `/collections/all`. The query string is kept.
   A Draft of the family was never public and keeps answering 404.
3. **Pipeline.** `status <collection> --families` shows the family as retired,
   with no next step. `release`, `prepare`, `stage`, `handoff`, `mapped`,
   `media` and `printful` refuse it when it is named (`--family <f>`) and skip
   it with `--families`. `verify` checks that its pages redirect and are not
   in the sitemap. The release checks are not applied to a retired family's
   products (their files may go stale); they apply again when it comes back.
4. **Copy.** Find the public texts that name the type as sold, and change only
   the words that became untrue: the curator's notes of the artists concerned
   (`data/art-registry.json`; the artist approval is not recorded again),
   `app/lib/llmsTxt.ts`, `app/routes/our-story.tsx`, the Christmas line labels
   (`app/lib/christmasDelivery.ts`) and hand-picked lists
   (`app/lib/giftPage.ts`). `scripts/artistShops.node-test.mjs` fails while a
   note names a type the artist's shop does not list. The policies kept in
   Shopify Admin are not in this repository: read them too.
5. **Shopify, after the change is live** (the owner, or on his word): archive
   the products in Admin. The feeds stop listing them with the deploy (a feed
   answer is cached for up to six hours); Merchant Center and Meta drop the
   rows on their next fetch. Do not delete the products, their media or their
   print files: a family may come back, and print media is shared.
6. **Bringing a family back.** The owner decides. Remove the `retired` record
   (the whole data change), set the products Active again in Admin and check
   their shipping profile, run `status` and `verify`, and restore the copy. If
   `status` shows missing or stale files, run
   `prepare <collection> --family <f>` first.

The two studio extension products retired the same day (Fine Art Greeting
Card, Fine Art Postcard) are not pipeline families. Their
`EXTENSION_RELEASE_FLAGS` are `false` and `RETIRED_STUDIO_PRODUCTS`
(`app/lib/catalogFilters.ts`) lists them, which gives their pages the
redirect to the shop page. To bring one back, set its flag to `true` and take
it off that list.

## Gates that need a person

- **Owner:** accepts any print `prepare` flags (below 150 PPI native, or cropped); approves prices; approves each detail a `detail` family prints (socks: `detailApprovals`, with the file's sha256); merges the release PR; retires a family or brings one back.
- **Prodigi mapping** is dashboard-only. Per row in the handoff: provider SKU as listed, **Standard** shipping, **100% full bleed**, quality **Excellent**, "Fulfilled by Prodigi automatically" on a fresh load. Record the channel product id Prodigi shows for the row.
- **Publishing** is automatic only when the Admin token has `read_publications` + `write_publications`. Without them `release` activates the products, prints the Admin clicks (Products → filter tag = collection title → select all → ⋯ → Include in sales channels), and is simply re-run afterwards. Google and Facebook & Instagram are deliberately not in `publications`.

## Verify

`verify` must pass, and a launch is not done without screenshots (in the
owner's Chrome, not a hidden pane) of: the shop filter
`/collections/all?capsule=<collection>`, one PDP, and the cart after add to
cart. Follow-ups outside this pipeline: Merchant Center feed items, social.

## Machine setup (once)

Credentials and launch evidence live outside any one worktree. Lookup order:
`CLARA_ENV_DIR` / `CLARA_LAUNCH_DIR`, then `~/.clara-mendes.json`, then the
main worktree:

```json
{"envDir": "<folder holding .env and .env.shopify-admin.local>", "launchDir": "<folder for launch evidence>"}
```

`prepare` needs Python with Pillow (`PYTHON` overrides the interpreter).

## Known traps

- Prodigi image processing can stall account-wide (22 Sep 2026: every upload sat at "Processing" for hours, including a 2 MB file that had processed fine four days earlier). Nothing on our side fixes it; wait, then re-check the library before mapping.
- Prodigi "Add from URL" accepts a public Shopify staged-upload URL (`stagedUploadsCreate`, resource `IMAGE`) when a file cannot be sent from disk; the Admin token has no `write_files` scope, so Shopify Files is not an option.
- Chrome-extension uploads: the Prodigi file input is recreated after every upload, so look it up again before each file, and send one file per call (10 MB limit).
- Prodigi: upload print files from the **Image library page**, not the editor modal (it wedges on "Uploading…"). Both modals drop the first typed search — type, check, retype. The shipping select needs a focusing click; confirm it took after a reload.
- Browser automation: file upload only reads files under the session's working directory — copy the print files there first. `ctrl+a` types a literal "a"; triple-click instead.
- Dev server in a worktree: start it with `npm --prefix <abs path> run dev -- --path <abs path>`; codegen dirties `*.generated.d.ts` — revert before committing.
- `?variant=` links do nothing on Hydrogen; link sizes with option params.

## What this does not cover

The fifteen launch originals (`data/original-art-catalog.json`, their own sync
scripts and landing pages), the extension families (`EXTENSION_RELEASE_FLAGS`)
and the personalised products (`PERSONALISED_RELEASE_FLAGS`) keep their
existing runbooks. New print collections get a shop filter, not a landing page.
