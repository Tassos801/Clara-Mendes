import {randomUUID} from 'node:crypto';

/**
 * The visitor a script run is, for Shopify's session count.
 *
 * Shopify opens a new "human" session for every Storefront API cart call that
 * says nothing about who sent it. The shipping quote run of 2026-12-02 showed
 * as 1,500 of them, each with a cart addition. Tried on the live store on
 * 2026-12-29: with the same ids on every request, ten cart calls were one
 * session, and with a name that says it is a bot, that session is counted
 * under bots. The ids are the headers Hydrogen itself sends for a visitor.
 *
 * One pair per run: a script that makes carts must send them on every request.
 */
const ids = {unique: randomUUID(), visit: randomUUID()};

export function scriptVisitorHeaders() {
  return {
    'X-Shopify-UniqueToken': ids.unique,
    'X-Shopify-VisitToken': ids.visit,
    'Shopify-Storefront-Y': ids.unique,
    'Shopify-Storefront-S': ids.visit,
    'User-Agent': 'clara-mendes-script-bot/1.0',
  };
}
