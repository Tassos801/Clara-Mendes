# Home sets (bundles) — design

Date: 2026-12-15. Owner request: "introduce bundles". The homepage stays as
it is (owner, same day).

## Owner decisions

- A set is the throw, the cushion and the mug of one artwork.
- Saving: 10% off.
- Rule: any three or more throws, cushions or mugs in the cart get the 10%.
  Shopify's built-in discounts count pieces; they cannot check "same artwork,
  one of each". The Shopify Bundles app and exact-set products were declined.

## What the buyer sees

- **Product pages.** Each throw, cushion and mug page of an artwork that is
  on sale in all three (30 artworks on 2026-12-15) shows a "Complete the set"
  block under the purchase panel: the three pieces, the cushion's size and
  filling choice, the set price, the full price struck through, the saving
  and one "Add the set" button.
- **Sets page.** `/sets` lists every set with its three pictures and set
  price. A card links to the throw's page at the set block. Linked from the
  Shop menu, the footer and the Gifts page. In the custom sitemap.
- **Wording.** Wherever a saving is shown: "10% off any three throws,
  cushions or mugs. Taken off in your cart." That is the real rule.
- **Cart and checkout.** The saving shows per line under the discount's
  title (`app/lib/cartDiscounts.ts` already does this for automatic
  discounts).

## How it works

- A set is three ordinary cart lines added in one submit, like Wall Sets
  (`app/lib/wallSets.ts`). No new Shopify products, nothing new in the
  merchant or Meta feeds, Printful fulfils each line as today.
- The 10% is one Shopify automatic discount made in Shopify admin (the Admin
  API token has no discount scope), titled "Home set 10% off": 10% off products of type Blankets,
  Cushions and Mugs (the hidden automated collection "Home set 10% (discount
  helper)", which a new throw, cushion or mug joins by itself), minimum
  quantity 3 of those products, all markets, no end date. It combines with
  no other discount, so it never stacks with the welcome code: a code
  replaces it only when the code saves the buyer more.
- Shopify rounds the saving down to the cent per piece (10% of EUR 24.99 is
  EUR 2.49), so the set of EUR 121.97 costs EUR 109.80, not 109.77.
- `app/lib/homeSetPricing.ts` mirrors that discount (percent, minimum
  pieces, product types) and does the price maths. If the discount in admin
  changes, change that file too.
- `app/lib/homeSets.ts` derives the sets from `data/art-product-catalog.json`:
  an artwork with a blanket, a cushion and a Printful mug on sale in the same
  collection. A new artwork joins by itself.
- The product-page loader reads the three members in the buyer's market with
  one short-cached Storefront query. The block is left out when a member is
  missing, off the catalog allowlist or has nothing the buyer can buy, or
  when the query fails. The page never depends on it.

## Order of release

1. Create the automatic discount in Shopify admin and confirm it with a real
   cart (Cyprus and United States): three pieces get 10%, two get none.
2. Only then deploy the storefront change, so the site never promises a
   saving checkout does not give.

## Margins

November audit (`black-friday-2026-11/AUDIT.md`), dearest EU country
(Hungary): a set at full price (EUR 121.97) leaves about EUR 60, at 10% off
(EUR 109.80) about EUR 48. Weakest case of the rule, three mugs: about EUR 41.

## Not in this round

- Throw + cushion pairs for the artworks with no mug (Line & Colour).
- A cart hint ("add one more piece for 10% off").
- Anything on the homepage.

## Checked with real carts (15 Dec 2026, Cyprus, Germany, United States)

- Set: 10% off each piece (EUR 109.80, USD 121.50); with the cushion insert
  EUR 127.80, USD 141.30.
- Three of one mug and three pieces of different artworks: 10% off.
- Two pieces, two pieces plus an art print, three T-shirts: no saving. A set
  plus an art print: the print stays at full price.
- Welcome code on a set: one 10%, never two (EUR 109.78 with the code,
  because the code's rounding saves two cents more; in USD the set saving
  stays and the code is not applied).

## Tests

`scripts/homeSets.node-test.mjs`: the sets derived from the catalog, the
price maths in EUR and USD, the discount constants, the product-page mount,
the wording, the route, the nav link and the sitemap entry.
