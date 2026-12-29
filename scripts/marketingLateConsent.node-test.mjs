import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CAMPAIGN_MAX_AGE_MS,
  SESSION_IDLE_MS,
  captureMarketingAttribution,
  clearMarketingAttribution,
  forgetLandingCampaign,
  landingCampaignUrl,
  rememberLandingCampaign,
} from '../app/lib/marketingAttribution.ts';
import {
  consentChoiceFromCustomerPrivacy,
  restoreLandingCampaign,
} from '../app/lib/landingCampaign.ts';

const STORAGE_KEY = 'clara.marketingAttribution.v1';
const ORIGIN = 'https://shopclaramendes.com';
const AD =
  '/artists?utm_source=google&utm_medium=display&utm_campaign=art&utm_content=12&gclid=click-1';

/** A browser with an address, a referrer, storage and a clock. */
function browser(t, path, {referrer = '', now = Date.UTC(2027, 0, 1)} = {}) {
  const stored = new Map();
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
  };
  const replaced = [];
  const page = {
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => void stored.set(key, value),
      removeItem: (key) => void stored.delete(key),
    },
    location: new URL(path, ORIGIN),
    history: {
      state: {idx: 1, key: 'abc'},
      replaceState(state, _title, url) {
        replaced.push({state, url});
        page.location = new URL(url, page.location);
      },
    },
  };
  globalThis.window = page;
  globalThis.document = {referrer};
  t.mock.timers.enable({apis: ['Date'], now});
  forgetLandingCampaign();
  t.after(() => {
    forgetLandingCampaign();
    globalThis.window = saved.window;
    globalThis.document = saved.document;
  });
  return {
    replaced,
    stored,
    snapshot: () => JSON.parse(stored.get(STORAGE_KEY) ?? 'null'),
    visit(next) {
      page.location = new URL(next, ORIGIN);
    },
    wait: (ms) => t.mock.timers.tick(ms),
  };
}

const privacy = ({banner, choice = ''}) => ({
  shouldShowBanner: () => banner,
  currentVisitorConsent: () => ({
    analytics: choice,
    marketing: choice,
    preferences: choice,
    sale_of_data: '',
  }),
});

test('the campaign that brought the visitor survives until a late Accept', (t) => {
  const page = browser(t, AD, {referrer: 'https://www.elcorreo.com/news?id=7'});
  rememberLandingCampaign();
  // Undecided on the second page: nothing may be on the device yet.
  page.wait(40_000);
  page.visit('/collections/all');
  clearMarketingAttribution();
  assert.equal(page.stored.size, 0);

  const {last_touch: touch, first_touch: first} =
    captureMarketingAttribution(true);
  assert.equal(touch.gclid, 'click-1');
  assert.equal(touch.utm_campaign, 'art');
  assert.equal(touch.source, 'google');
  assert.equal(touch.referrer, 'https://www.elcorreo.com/news');
  assert.match(touch.landing_page, /\/artists\?utm_source=google/);
  assert.equal(touch.captured_at, '2027-01-01T00:00:00.000Z');
  assert.deepEqual(first, touch);
  assert.equal(page.snapshot().last_touch.gclid, 'click-1');
});

test('a visitor who declines leaves nothing behind for a later Accept', (t) => {
  const page = browser(t, AD);
  rememberLandingCampaign();
  forgetLandingCampaign();
  clearMarketingAttribution();
  page.visit('/collections/all');
  assert.equal(landingCampaignUrl(), null);
  assert.equal(captureMarketingAttribution(true).last_touch.gclid, undefined);
});

test('a landing without campaign tags is not remembered', (t) => {
  browser(t, '/artists?country=CY');
  rememberLandingCampaign();
  assert.equal(landingCampaignUrl(), null);
});

test('a campaign counts for 90 days, then a direct visit is direct', (t) => {
  const page = browser(t, AD);
  captureMarketingAttribution(true);
  page.visit('/');
  page.wait(CAMPAIGN_MAX_AGE_MS - 60_000);
  assert.equal(captureMarketingAttribution(true).last_touch.gclid, 'click-1');
  page.wait(120_000);
  const later = captureMarketingAttribution(true);
  assert.equal(later.last_touch.gclid, undefined);
  assert.equal(later.last_touch.source, 'direct');
  assert.equal(later.first_touch.gclid, undefined);
});

test('an older tab does not overwrite a newer ad click', (t) => {
  const page = browser(t, AD);
  rememberLandingCampaign();
  captureMarketingAttribution(true);
  // Another tab, a minute later, opened from another ad.
  page.wait(60_000);
  const other = page.snapshot();
  other.last_touch = {
    ...other.last_touch,
    captured_at: new Date().toISOString(),
    gclid: 'click-2',
  };
  page.stored.set(STORAGE_KEY, JSON.stringify(other));
  page.wait(60_000);
  page.visit('/collections/all');
  const snapshot = captureMarketingAttribution(true);
  assert.equal(snapshot.last_touch.gclid, 'click-2');
  assert.equal(snapshot.first_touch.gclid, 'click-1');
});

test('a new visit gets a new session id, one visit keeps its own', (t) => {
  const page = browser(t, '/');
  const first = captureMarketingAttribution(true).session_id;
  // Browsing for longer than the idle time, never idle that long.
  for (let step = 0; step < 4; step += 1) {
    page.wait(SESSION_IDLE_MS - 60_000);
    assert.equal(captureMarketingAttribution(true).session_id, first);
  }
  page.wait(SESSION_IDLE_MS + 1);
  assert.notEqual(captureMarketingAttribution(true).session_id, first);
});

test('a record from before this change keeps its campaign and starts a session', (t) => {
  const page = browser(t, '/');
  const touch = {
    captured_at: '2026-12-20T00:00:00.000Z',
    landing_page: `${ORIGIN}/artists?gclid=old`,
    source: 'google',
    gclid: 'old',
  };
  page.stored.set(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      session_id: 'old-session',
      current_page: ORIGIN,
      first_touch: touch,
      last_touch: touch,
    }),
  );
  const snapshot = captureMarketingAttribution(true);
  assert.equal(snapshot.last_touch.gclid, 'old');
  assert.notEqual(snapshot.session_id, 'old-session');
});

test('Accept puts the campaign back in the address, so Shopify reads it too', (t) => {
  const page = browser(t, AD);
  rememberLandingCampaign();
  page.visit('/collections/all?sort=new');
  restoreLandingCampaign({analyticsAllowed: true, marketingAllowed: true});
  assert.equal(page.replaced.length, 1);
  const {state, url} = page.replaced[0];
  // React Router's own entry stays, so Back still works.
  assert.deepEqual(state, {idx: 1, key: 'abc'});
  assert.equal(
    url,
    '/collections/all?sort=new&utm_source=google&utm_medium=display&utm_campaign=art&utm_content=12&gclid=click-1',
  );
  // Once: the next consent event changes nothing.
  restoreLandingCampaign({analyticsAllowed: true, marketingAllowed: true});
  assert.equal(page.replaced.length, 1);
});

test('analytics without marketing brings back the campaign name, not the click id', (t) => {
  const page = browser(t, AD);
  rememberLandingCampaign();
  page.visit('/collections/all');
  restoreLandingCampaign({analyticsAllowed: true, marketingAllowed: false});
  assert.match(page.replaced[0].url, /utm_campaign=art/);
  assert.doesNotMatch(page.replaced[0].url, /gclid/);
});

test('the address is left alone on the landing page and after Decline', (t) => {
  const page = browser(t, AD);
  rememberLandingCampaign();
  restoreLandingCampaign({analyticsAllowed: true, marketingAllowed: true});
  assert.equal(page.replaced.length, 0);
  page.visit('/collections/all');
  restoreLandingCampaign({analyticsAllowed: false, marketingAllowed: false});
  assert.equal(page.replaced.length, 0);
});

test('a consent event before any choice is not a choice', () => {
  assert.equal(
    consentChoiceFromCustomerPrivacy(privacy({banner: true})),
    'open',
  );
  assert.equal(
    consentChoiceFromCustomerPrivacy(privacy({banner: true, choice: 'no'})),
    'made',
  );
  // Where no banner is shown (outside the EU) there is nothing to wait for.
  assert.equal(
    consentChoiceFromCustomerPrivacy(privacy({banner: false})),
    'made',
  );
  assert.equal(consentChoiceFromCustomerPrivacy(null), 'open');
});
