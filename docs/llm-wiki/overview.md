# Clara Mendes Store Overview

Clara Mendes is a custom Shopify Hydrogen storefront leading with an owned
original-art collection for quiet interiors. The storefront is built with
Hydrogen, React Router, Vite, TypeScript, Shopify Storefront API, and Customer
Account API generated types.

Sources: [README](../../README.md), [package.json](../../package.json).

## Current Store Shape

- Storefront brand: Clara Mendes.
- Positioning: original Clara Mendes art for quieter walls and everyday living.
- Framework: Shopify Hydrogen `2026.4.4`, React Router `7.16.0`, Vite `6.4.3`.
- Runtime: Oxygen-style worker entry through `server.ts`.
- Storefront data: Shopify Storefront API through Hydrogen context.
- Customer account data: Customer Account API routes and generated query types.
- Product operations: Shopify Admin automation scripts.

## Current Catalog Snapshot

The store has fifteen original art prints across five capsules, each sold in
three sizes (8 × 10 at €29.99, 16 × 20 at €39.99, 20 × 24 at €49.99). All
fifteen are Active, available for sale, and visible through the configured
production Storefront API. They were activated even though the selected
Standard shipping method fails the documented landed-cost gate, Prodigi
billing is not configured, and no physical samples have been inspected.

This snapshot is of the July 2026 launch. The lines added since, and the
five formats the owner retired on 2026-12-02 (hanger, acrylic and metal
prints, greeting cards and postcards), are in
[Catalog And Products](modules/catalog-and-products.md).

| Metric                   | Value |
| ------------------------ | ----: |
| Product count            |    15 |
| Missing product count    |     0 |
| Active product count     |    15 |
| Storefront-visible count |    15 |
| Product issue count      |     0 |
| Product warning count    |     0 |
| Image warning count      |     0 |
| Variant issue count      |     0 |

## Current Launch Batch

Current launch capsules:

- Quiet Form I, II, and III
- Patina Blue I, II, and III
- Neo Deco I, II, and III
- Midnight Garden I, II, and III
- Sunlit Mosaic I, II, and III

## Most Important Operational Risks

- Public Oxygen/final domain and production environment variables must be
  confirmed before launch.
- Shopify checkout, payments, taxes, order emails, policies, and support process
  must be verified in Shopify Admin.
- Active Shopify products can accept orders while Prodigi automatic
  fulfillment is blocked by missing billing. The cost decision and physical
  samples also remain open.
- Catalog cleanup in Shopify Admin should remain aligned with storefront
  filtering so off-theme products cannot leak into search, feeds, SEO, or
  future routes.

Sources: [Launch readiness](../launch-readiness.md),
[Shopify Admin cleanup](../shopify-admin-cleanup.md).
