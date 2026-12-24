import assert from 'node:assert/strict';
import {globSync, readFileSync} from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');
// JumpLink.tsx quotes the plain form where it says why not to use it.
const files = globSync('app/**/*.tsx', {cwd: root})
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path !== 'app/components/JumpLink.tsx');

/** Every opening `<a …>` tag, up to the `>` that is outside its braces. */
function anchorTags(source) {
  return [...source.matchAll(/<a\s/g)].map(({index}) => {
    let depth = 0;
    for (let i = index; i < source.length; i += 1) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      else if (source[i] === '>' && depth === 0) return source.slice(index, i + 1);
    }
    return source.slice(index);
  });
}

test('no plain link jumps down its own page', () => {
  assert.ok(files.length > 100, 'the pages were found');
  const plain = [];
  let scrollThemselves = 0;
  for (const file of files) {
    for (const tag of anchorTags(read(file))) {
      if (!/href=(?:"#|'#|\{\s*[`'"]#|\{[^}]*\?\s*[`'"]#)/.test(tag)) continue;
      // A link with a handler of its own opens or scrolls to its section.
      if (/onClick=/.test(tag)) scrollThemselves += 1;
      else plain.push(`${file}: ${tag.replace(/\s+/g, ' ')}`);
    }
  }
  assert.deepEqual(plain, [], 'use <JumpLink section="…"> instead');
  assert.equal(scrollThemselves, 4, 'a new handler must call preventDefault; then raise this number');
});

test('the finder of plain links sees the forms people write', () => {
  const [one, two] = anchorTags('<a className="x" href={`#${id}`}>a</a> <a href="#b" onClick={(e) => e.preventDefault()}>b</a>');
  assert.equal(one, '<a className="x" href={`#${id}`}>');
  assert.equal(two, '<a href="#b" onClick={(e) => e.preventDefault()}>');
});

test('a jump link keeps the address, scrolls by the router and moves the keyboard', () => {
  const source = read('app/components/JumpLink.tsx');
  assert.match(source, /to=\{\{hash: `#\$\{section\}`, search\}\}/);
  // The default scrolls to the section; this would switch it off.
  assert.doesNotMatch(source, /preventScrollReset/);
  assert.match(source, /section\.focus\(\{preventScroll: true\}\)/);
  assert.match(source, /event\.metaKey \|\| event\.ctrlKey/);
});

test('each page with jump links has the sections they name', () => {
  const pages = {
    'app/routes/clothing.tsx': ['clothing-lines'],
    'app/routes/our-story.tsx': ['os-letter'],
    'app/routes/blogs.$blogHandle._index.tsx': ['kot-issues'],
  };
  for (const [file, ids] of Object.entries(pages)) {
    const source = read(file);
    for (const id of ids) {
      // A link of its own, or the blue plane of the page's top (PageHead).
      assert.match(source, new RegExp(`section(="|: ')${id}["']`), file);
      assert.match(source, new RegExp(`id="${id}"`), file);
    }
  }
  assert.match(read('app/routes/your-sky.tsx'), /section="design"/);
  // The clothing filters, the sort and "View more" return to the pieces.
  assert.match(read('app/routes/clothing.tsx'), /id="pieces"/);
  assert.match(read('app/routes/gifts.tsx'), /section=\{`gifts-\$\{band\.key\}`\}/);
  assert.match(read('app/routes/black-friday.tsx'), /section=\{`bf-\$\{group\.key\}`\}/);
  assert.match(read('app/routes/policies.$handle.tsx'), /section=\{section\.id\}/);
});
