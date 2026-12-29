import assert from 'node:assert/strict';
import test from 'node:test';
import * as registryModule from '../app/lib/artRegistry.ts';
import * as crops from '../app/lib/museumCrops.ts';
import * as prints from '../app/lib/printCatalog.ts';

const FLOATING_WORLD = prints.PRINT_CATALOG.collections.find(
  (collection) => collection.slug === 'floating-world',
);

/** A synthetic landscape work, 4000×2500, with an inset printed area. */
const SIZE = {height: 2500, width: 4000};
const AREA = {bottom: 0.98, left: 0.02, right: 0.98, top: 0.02};
const centred = {cx: 0.5, cy: 0.5};
const spec = (overrides = {}) => ({
  area: AREA,
  canvas: centred,
  card: centred,
  case: centred,
  postcard: centred,
  ...overrides,
});

test('the shipped crop data is valid and frames every Floating World work', () => {
  assert.deepEqual(crops.validateMuseumCrops(), []);
  for (const print of FLOATING_WORLD.prints)
    assert.ok(
      crops.MUSEUM_CROPS.crops[print.artworkId],
      `${print.slug} has crops`,
    );
  // Crops are proposals until the owner approves them, work by work.
  for (const entry of Object.values(crops.MUSEUM_CROPS.crops))
    assert.equal(typeof entry.approval.approved, 'boolean');
});

test('crop approval is per work, so a work added later starts unapproved', () => {
  const id = FLOATING_WORLD.prints[0].artworkId;
  assert.equal(crops.cropsApproved(id), true);
  const data = structuredClone(crops.MUSEUM_CROPS);
  data.crops[id].approval = {approved: false};
  assert.equal(crops.cropsApproved(id, data), false);
  assert.equal(crops.cropsApproved('aic-0', data), false);
  // A work lists only the shapes its products use.
  delete data.crops[id].card;
  delete data.crops[id].postcard;
  assert.deepEqual(
    crops.cropPlan(id, {data}).shapes.map((entry) => entry.shape),
    ['case', 'canvas'],
  );
  assert.deepEqual(
    crops.validateMuseumCrops(data, registryModule.ART_REGISTRY),
    [],
  );
  assert.throws(
    () => crops.cropBox(SIZE, data.crops[id], 'card'),
    /no card crop/,
  );
});

test('every shipped crop has its exact aspect, stays printed, and prints sharp', () => {
  for (const print of FLOATING_WORLD.prints) {
    const plan = crops.cropPlan(print.artworkId);
    const {area} = crops.MUSEUM_CROPS.crops[print.artworkId];
    for (const entry of plan.shapes) {
      const {box, shape} = entry;
      const aspect = crops.shapeAspect(shape, plan.size);
      assert.ok(
        Math.abs(box.width - box.height * aspect) <= 1,
        `${print.slug} ${shape} aspect`,
      );
      assert.ok(
        box.left >= Math.round(area.left * plan.size.width),
        `${print.slug} ${shape} left`,
      );
      assert.ok(
        box.top >= Math.round(area.top * plan.size.height),
        `${print.slug} ${shape} top`,
      );
      assert.ok(
        box.left + box.width <= Math.round(area.right * plan.size.width),
        `${print.slug} ${shape} right`,
      );
      assert.ok(
        box.top + box.height <= Math.round(area.bottom * plan.size.height),
        `${print.slug} ${shape} bottom`,
      );
      // Small products must not need a ppi exception.
      if (shape !== 'canvas')
        assert.equal(
          entry.verdict,
          'qualified',
          `${print.slug} ${shape} ${entry.ppi}`,
        );
    }
    const caseEntry = plan.shapes.find((entry) => entry.shape === 'case');
    const file = caseEntry.file;
    assert.ok(Math.abs(file.width - file.height * crops.CASE_FILE_ASPECT) <= 1);
    assert.ok(file.left >= 0 && file.left + file.width <= plan.size.width);
    assert.ok(
      file.left <= caseEntry.box.left &&
        file.left + file.width >= caseEntry.box.left + caseEntry.box.width,
    );
  }
});

test('a crop is the largest box of its aspect, tightened by zoom and kept inside', () => {
  const card = crops.cropBox(SIZE, spec(), 'card');
  // Landscape work, portrait card: the printed height bounds the box.
  assert.equal(card.height, 2400);
  assert.equal(card.width, Math.round(2400 * (1529 / 2161)));
  assert.equal(card.left, Math.round(2000 - card.width / 2));

  const zoomed = crops.cropBox(
    SIZE,
    spec({card: {cx: 0.5, cy: 0.5, zoom: 2}}),
    'card',
  );
  assert.equal(zoomed.height, 1200);

  // A centre near the edge slides the box in rather than cutting it.
  const edge = crops.cropBox(SIZE, spec({card: {cx: 0, cy: 0.5}}), 'card');
  assert.equal(edge.left, 80);

  // Canvas follows the work: 5:4 for this landscape work.
  const canvas = crops.cropBox(SIZE, spec(), 'canvas');
  assert.ok(Math.abs(canvas.width / canvas.height - 5 / 4) < 0.002);
  const portrait = crops.cropBox({height: 4000, width: 2500}, spec(), 'canvas');
  assert.ok(Math.abs(portrait.width / portrait.height - 4 / 5) < 0.002);
});

test('a portrait work’s phone-case crop leaves room for its 4:5 file', () => {
  const size = {height: 3800, width: 2600};
  const box = crops.cropBox(size, spec(), 'case');
  assert.ok(box.height <= size.width / crops.CASE_FILE_ASPECT);
  const file = crops.caseFileBox(size, box);
  assert.ok(file.width <= size.width);
  assert.equal(file.height, box.height);
});

test('the crop validator refuses unsafe data', () => {
  const [id] = Object.keys(crops.MUSEUM_CROPS.crops);
  const base = structuredClone(crops.MUSEUM_CROPS);
  const problems = (mutate) => {
    const data = structuredClone(base);
    mutate(data);
    return crops
      .validateMuseumCrops(data, registryModule.ART_REGISTRY)
      .join('\n');
  };
  assert.match(
    problems((d) => (d.crops[id].case.cx = 1.4)),
    /case needs cx and cy/,
  );
  assert.match(
    problems((d) => (d.crops[id].card.zoom = 4)),
    /card\.zoom must be between 1 and 3/,
  );
  assert.match(
    problems((d) => (d.crops[id].area.right = 0.3)),
    /area must be fractions/,
  );
  assert.match(
    problems((d) => (d.crops['met-0'] = d.crops[id])),
    /met-0: unknown artwork/,
  );
  assert.match(
    problems((d) => (d.crops[id].approval = {approved: true})),
    /records who approved and when/,
  );
  assert.match(
    problems((d) => delete d.crops[id].approval),
    /approval\.approved must be true or false/,
  );
  assert.match(
    problems((d) => delete d.crops[id].chosen),
    /who chose the crops/,
  );
  assert.match(
    problems((d) => {
      for (const shape of crops.CROP_SHAPES) delete d.crops[id][shape];
    }),
    /needs at least one shape/,
  );
});

test('a straightened crop and a web picture of the printed area are recorded, work by work', () => {
  const data = structuredClone(crops.MUSEUM_CROPS);
  const {straighten} = data.crops['mia-146810'];
  assert.ok(straighten.degrees > 0 && straighten.degrees < 1);
  straighten.degrees = 5;
  data.crops['mia-80155'].webPicture = 'sheet';
  assert.match(crops.validateMuseumCrops(data).join('\n'), /mia-146810: straighten needs/);
  assert.match(crops.validateMuseumCrops(data).join('\n'), /mia-80155: webPicture can only/);

  // Without the record the web pictures show the whole master, as before.
  assert.equal(crops.webPictureBox(SIZE, spec()), null);
  assert.equal(crops.webPictureBox(SIZE, undefined), null);
  assert.deepEqual(
    crops.webPictureBox(SIZE, spec({webPicture: 'printed-area'})),
    {height: 2400, left: 80, top: 50, width: 3840},
  );
  // A straightened work's picture is cut from the turned photograph.
  assert.deepEqual(
    crops.webPictureBox(SIZE, crops.MUSEUM_CROPS.crops['mia-146810']),
    {degrees: 0.65, height: 10269, left: 1050, top: 990, width: 8098},
  );
});
