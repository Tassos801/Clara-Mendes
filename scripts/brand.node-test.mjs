import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BRAND} from '../app/content/brand.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.d\.ts$/.test(name) ? [full] : [];
  });
}

const BANNED = [
  /original art\b/i,
  /original works?\b/i,
  /original piece/i,
  /something original/i,
  /original clara mendes/i,
  /objects with soul/i,
  // Our own prints and designs are "our own", never "originals": the word
  // is kept for the source image ("where each original is held").
  /\boriginals\b/i,
  /\boriginal (compositions?|designs?|prints?)\b/i,
  /\b(an|each) original\b(?! (artwork|image|is held))/i,
];

test('the hero keeps the owner line when the featured throw cannot be shown', () => {
  assert.equal(BRAND.hero.headline, 'Wherever it leads.');
  assert.equal(BRAND.hero.throwHeadline, 'Art you can curl up in.');
  assert.equal(BRAND.hero.throwName, 'Vermeer’s The Milkmaid throw');
  const home = readFileSync(path.join(ROOT, 'app/routes/_index.tsx'), 'utf8');
  assert.match(home, /featured \? BRAND.hero.throwHeadline : BRAND.hero.headline/);
});

test('no brand sentence falls back on "original" as the umbrella word', () => {
  const text = JSON.stringify(BRAND);
  assert.doesNotMatch(text, /original art/i);
  assert.doesNotMatch(text, /original works?/i);
  assert.doesNotMatch(text, /something original/i);
});

test('SEO descriptions fit the 155-character truncation', () => {
  assert.ok(BRAND.seo.defaultDescription.length <= 155);
  assert.ok(BRAND.seo.homeDescription.length <= 155);
  assert.ok(BRAND.ourStory.description.length <= 155);
});

test('the copy guard catches "originals" for our own work, not the source image', () => {
  const caught = (text) => BANNED.some((pattern) => pattern.test(text));
  for (const text of [
    'Six curated originals in three sizes.',
    'Every print is an original composition.',
    'Each print is an original, giclée-printed.',
    'three original designs, inspired by',
    'five coordinated trios of original prints',
  ])
    assert.ok(caught(text), text);
  for (const text of [
    'A print of the original artwork.',
    'where each original is held.',
    'Six curated prints of our own in three sizes.',
  ])
    assert.ok(!caught(text), text);
});

test('no page claims "original art" as the brand again', () => {
  const offenders = [];
  for (const file of sourceFiles(path.join(ROOT, 'app'))) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      // Comments may describe history; shoppers never read them.
      if (/^(\/\/|\*|\/\*)/.test(trimmed)) return;
      if (BANNED.some((pattern) => pattern.test(line)))
        offenders.push(`${path.relative(ROOT, file)}:${index + 1}: ${trimmed}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test('the founder letter is complete and the portrait exists', () => {
  assert.equal(BRAND.letter.title, 'A letter from Nicosia.');
  assert.equal(BRAND.letter.paragraphs.length, 4);
  assert.match(BRAND.letter.paragraphs[0], /Tassos Dimitriou/);
  assert.equal(BRAND.letter.signature, '— Tassos');
  assert.ok(BRAND.letter.portraitAlt.length > 10);
  const text = JSON.stringify(BRAND.letter);
  assert.doesNotMatch(text, /\bAI\b|artificial|generated|painted|hand-drawn/i);
  assert.ok(
    statSync(path.join(ROOT, 'public', BRAND.letter.portrait)).size > 10_000,
    'portrait file exists',
  );
  const story = readFileSync(path.join(ROOT, 'app/routes/our-story.tsx'), 'utf8');
  assert.match(story, /BRAND\.letter\.paragraphs\.map/);
  assert.match(story, /href="#os-letter"/);
  assert.match(story, /'@type': 'Person'/);
});

test('the newsletter copy and forms are wired', () => {
  assert.match(BRAND.newsletter.success('WELCOME10'), /WELCOME10/);
  assert.doesNotMatch(BRAND.newsletter.success(null), /code/i);
  assert.match(BRAND.newsletter.footerLine('X'), /10% off/);
  assert.doesNotMatch(BRAND.newsletter.footerLine(null), /10%/);
  const form = readFileSync(path.join(ROOT, 'app/components/NewsletterForm.tsx'), 'utf8');
  assert.match(form, /action=\{NEWSLETTER_ACTION\}|action="\/api\/subscribe"/);
  assert.match(form, /NEWSLETTER_HONEYPOT_FIELD/);
  assert.match(form, /hydrated \? <input type="hidden" name="_fetcher"/);
  const shell = readFileSync(path.join(ROOT, 'app/components/ClaraShell.tsx'), 'utf8');
  assert.match(shell, /<NewsletterForm variant="footer"/);
  // The homepage uses the footer's one-line sign-up like every other page.
  const home = readFileSync(path.join(ROOT, 'app/routes/_index.tsx'), 'utf8');
  assert.doesNotMatch(home, /NewsletterForm|journal-teaser|newsletter--footer/);
});
