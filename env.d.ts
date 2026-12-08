/// <reference types="vite/client" />
/// <reference types="react-router" />
/// <reference types="@shopify/oxygen-workers-types" />
/// <reference types="@shopify/hydrogen/react-router-types" />

// Enhance TypeScript's built-in typings.
import '@total-typescript/ts-reset';

declare global {
  /**
   * Additional environment variables merged into Hydrogen's `Env`.
   * `SHOPIFY_ADMIN_ACCESS_TOKEN` (or `SHOPIFY_CLIENT_ID`/`SHOPIFY_CLIENT_SECRET`)
   * powers the server-side reviews and newsletter features
   * (app/lib/reviews.server.ts). They are optional so the storefront still
   * type-checks and runs before the token is provisioned.
   */
  interface Env {
    PUBLIC_GTM_CONTAINER_ID?: string;
    /**
     * Meta pixel (dataset) id, or several separated by commas; unset = no
     * Meta pixel (app/lib/metaPixel.ts).
     */
    PUBLIC_META_PIXEL_ID?: string;
    SHOPIFY_ADMIN_ACCESS_TOKEN?: string;
    /**
     * Dev Dashboard app credentials. When set, the server mints short-lived
     * Admin tokens itself (client-credentials grant, app/lib/adminToken.server.ts);
     * SHOPIFY_ADMIN_ACCESS_TOKEN remains an override for a static token.
     */
    SHOPIFY_CLIENT_ID?: string;
    SHOPIFY_CLIENT_SECRET?: string;
    /** Shown to subscribers once the owner has created the code in Shopify. */
    NEWSLETTER_WELCOME_CODE?: string;
    /**
     * "Your Sky" personalised star map (docs/your-sky-release.md).
     * All optional so the storefront runs before they are provisioned; the
     * cart action and fulfilment routes degrade to clear errors without them.
     */
    /** Random 32+ byte secret; signs cart line parameters and print tokens. */
    SKY_SIGNING_SECRET?: string;
    /** Custom app API secret key; verifies Shopify webhook HMACs. */
    SHOPIFY_WEBHOOK_SECRET?: string;
    PRODIGI_API_KEY?: string;
    /** https://api.sandbox.prodigi.com (default) or https://api.prodigi.com */
    PRODIGI_API_BASE?: string;
    /** Cloudprinter CloudCore API key; without it puzzle lines are logged, not sent. */
    CLOUDPRINTER_API_KEY?: string;
    /** 'true' only while that key's API interface is in Sandbox mode (lets Shopify test orders through). */
    CLOUDPRINTER_SANDBOX?: string;
    /** https base for the puzzle print file paths in app/lib/puzzle/printFiles.ts. */
    CLOUDPRINTER_FILES_BASE?: string;
    /** Phone sent to Cloudprinter when an order has none (Cloudprinter requires one). */
    CLOUDPRINTER_FALLBACK_PHONE?: string;
    /** 'true' only on the Oxygen preview environment: lets a staged personalised PDP render for the end-to-end test. */
    SKY_PREVIEW_UNLOCK?: string;
    /** 'true' only on a preview environment: renders the staged Art Tough Phone Case page before its release flag flips. */
    CASE_PREVIEW_UNLOCK?: string;
  }
}
