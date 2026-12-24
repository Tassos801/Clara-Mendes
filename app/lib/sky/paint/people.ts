/**
 * The people in the picture: small, seen from behind, looking up. No faces
 * and no fixed ages or genders, so anyone can be them. One wears a coat the
 * blue of the night, one brick red, and the child a yellow raincoat.
 */
import type {Brush} from './brush.ts';
import {
  colour,
  CREAM,
  lighten,
  mix,
  YELLOW,
  type Colour,
  type HourPalette,
} from './colour.ts';
import type {Painting} from './composition.ts';
import {groundLine, peopleSide} from './land.ts';
import {clamp} from './random.ts';

const NIGHT_BLUE = colour('#34406f');
const BRICK = colour('#a8462f');
const RAINCOAT = colour('#e3ad33');
const SCARF = colour('#e8b93f');
const DARK_HAIR = colour('#2a1d1a');
const BROWN_HAIR = colour('#5b3a26');
const SKIN = colour('#c98d68');
const TROUSERS = colour('#1c2136');

type Figure = {
  /** Middle of the feet, sheet points. */
  x: number;
  y: number;
  height: number;
  coat: Colour;
  hair: Colour;
  scarf?: Colour;
  hood?: boolean;
  /** Head leaning, −1 left … 1 right. */
  tilt: number;
  /** Where each hand is, in figure units (across, up); null hangs down. */
  left?: [number, number] | null;
  right?: [number, number] | null;
};

/** Half outline of a coat from neck to hem: [across, up] in body heights. */
const COAT: Array<[number, number]> = [
  [0.034, 0.85],
  [0.085, 0.825],
  [0.122, 0.775],
  [0.116, 0.68],
  [0.1, 0.57],
  [0.112, 0.45],
  [0.134, 0.33],
  [0.146, 0.25],
];
const CHILD_COAT: Array<[number, number]> = [
  [0.04, 0.8],
  [0.1, 0.76],
  [0.135, 0.68],
  [0.142, 0.56],
  [0.158, 0.42],
  [0.18, 0.26],
];

function widthAt(outline: Array<[number, number]>, up: number) {
  for (let i = 1; i < outline.length; i++) {
    const [w0, h0] = outline[i - 1];
    const [w1, h1] = outline[i];
    if (up >= h1) return w0 + ((w1 - w0) * (h0 - up)) / (h0 - h1);
  }
  return outline[outline.length - 1][0];
}

export function paintPeople({
  brush,
  painting,
  palette,
}: {
  brush: Brush;
  painting: Painting;
  palette: HourPalette;
}) {
  if (painting.people === 'none') return;
  const {box, lights} = painting;
  const {random} = brush;
  const side = peopleSide(painting);
  const x = side < 0 ? box.x0 + 122 : box.x1 - 122;
  const line = groundLine(painting);
  // The light they look at gives them an edge.
  const towards = side < 0 ? 1 : -1;
  const main = lights.some((l) => l.kind === 'moon' || l.kind === 'sun');
  const dusk = clamp((painting.sunAltitude + 16) / 20);
  const shade = palette.land[3];
  const inLight = (c: Colour) => mix(c, shade, 0.34 - 0.26 * dusk);

  const draw = (f: Figure) => {
    const h = f.height;
    const at = (across: number, up: number): [number, number] => [
      f.x + across * h,
      f.y - up * h,
    ];
    const child = Boolean(f.hood);
    const outline = child ? CHILD_COAT : COAT;
    const coat = inLight(f.coat);
    const ridge = (points: Array<[number, number]>) =>
      points.flatMap(([a, u]) => at(a, u));

    // Legs and shoes.
    for (const s of [-1, 1]) {
      brush.stroke(
        ridge([
          [s * 0.045, 0.32],
          [s * 0.05, 0.16],
          [s * 0.054, 0.02],
        ]),
        h * (child ? 0.085 : 0.066),
        inLight(TROUSERS),
        {relief: 0.03, taper: 0.1, loose: 0},
      );
      brush.dab(...at(s * 0.06, 0.012), h * 0.036, inLight(DARK_HAIR), 0.1);
    }
    // Arms: down at the side, or to a hand they hold.
    const top = outline[2];
    for (const s of [-1, 1] as const) {
      const hand = s < 0 ? f.left : f.right;
      const end: [number, number] = hand ?? [s * 0.158, child ? 0.36 : 0.42];
      const elbow: [number, number] = hand
        ? [(s * top[0] + end[0]) / 2 + s * 0.012, (top[1] + end[1]) / 2 - 0.02]
        : [s * 0.166, 0.6];
      const arm = ridge([[s * (top[0] - 0.02), top[1] + 0.005], elbow, end]);
      brush.stroke(arm, h * 0.062, lighten(coat, -0.025), {
        relief: 0.04,
        taper: 0.1,
        loose: 1,
      });
      brush.dab(...at(...end), h * 0.02, inLight(SKIN), 0.1);
    }
    // The coat.
    const body: number[] = [];
    for (const [a, u] of outline) body.push(...at(a, u));
    body.push(...at(0, outline[outline.length - 1][1] - 0.012));
    for (const [a, u] of [...outline].reverse()) body.push(...at(-a, u));
    brush.shape(body, coat);
    const hem = outline[outline.length - 1][1];
    const collar = outline[0][1];
    for (let i = 0; i < 15; i++) {
      const across = -0.86 + (1.72 * i) / 14 + (random() - 0.5) * 0.08;
      const from = collar - 0.05 - 0.1 * Math.abs(across) - 0.16 * random();
      const to = Math.max(hem + 0.012, from - 0.2 - 0.36 * random());
      const fold: Array<[number, number]> = [];
      for (let j = 0; j <= 4; j++) {
        const up = from + ((to - from) * j) / 4;
        fold.push([across * widthAt(outline, up), up]);
      }
      const lit = across * towards > 0.35 ? 0.05 : -0.02;
      brush.stroke(ridge(fold), h * 0.03, lighten(coat, (random() - 0.5) * 0.09 + lit), {
        relief: 0.045,
        loose: 0,
      });
    }
    // The edge that catches the light.
    if (main) {
      const edge: Array<[number, number]> = [];
      for (let j = 0; j <= 5; j++) {
        const up = collar - 0.04 - ((collar - hem - 0.1) * j) / 5;
        edge.push([towards * widthAt(outline, up) * 0.95, up]);
      }
      brush.stroke(ridge(edge), h * 0.018, mix(coat, YELLOW, 0.62), {relief: 0, taper: 0.6});
    }
    // Neck, head, hair.
    const lean = f.tilt * 0.03;
    const headUp = child ? 0.875 : 0.922;
    const size = child ? 0.092 : 0.06;
    brush.stroke(
      ridge([[0, collar - 0.02], [lean * 0.4, collar + 0.03], [lean * 0.7, headUp - 0.03]]),
      h * 0.05,
      inLight(SKIN),
      {relief: 0, taper: 0.1},
    );
    const cap = f.hood ? coat : inLight(f.hair);
    const head: number[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const [hx, hy] = at(lean, headUp);
      head.push(
        hx + Math.cos(a) * size * h * 0.92,
        hy + Math.sin(a) * size * h * (f.hood ? 1.02 : 1.12),
      );
    }
    brush.shape(head, cap);
    for (let i = 0; i < 6; i++) {
      const s = -0.72 + (1.44 * i) / 5;
      const [hx, hy] = at(lean, headUp);
      const r = size * h;
      brush.stroke(
        [hx + s * r * 0.35, hy - r * 0.95, hx + s * r * 0.86, hy - r * 0.2, hx + s * r * 0.8, hy + r * 0.72],
        r * 0.32,
        lighten(cap, (random() - 0.4) * 0.09 + (s * towards > 0.3 ? 0.05 : 0)),
        {relief: 0.04, loose: 0},
      );
    }
    if (main) {
      const [hx, hy] = at(lean, headUp);
      const r = size * h;
      const glint: number[] = [];
      for (let j = 0; j <= 4; j++) {
        const a = -1.25 + j * 0.42;
        glint.push(hx + towards * Math.cos(a) * r * 0.93, hy + Math.sin(a) * r * 1.05);
      }
      brush.stroke(glint, h * 0.015, mix(cap, CREAM, 0.6), {relief: 0, taper: 0.6});
    }
    if (f.scarf) {
      const scarf = inLight(f.scarf);
      brush.stroke(
        ridge([[-0.06, collar - 0.004], [0, collar + 0.012], [0.062, collar - 0.002]]),
        h * 0.05,
        scarf,
        {relief: 0.06, taper: 0.15, loose: 1},
      );
      brush.stroke(
        ridge([[-0.03, collar], [-0.052, collar - 0.09], [-0.045, collar - 0.18]]),
        h * 0.036,
        lighten(scarf, -0.02),
        {relief: 0.06, taper: 0.1, loose: 1},
      );
    }
  };

  // Some blades in front of the shoes, so they stand in the grass.
  const grass = (reach: number) => {
    const blade = mix(lighten(shade, -0.03), palette.land[1], 0.42);
    for (let across = -reach; across < reach; across += 1.9) {
      const at = x + across + random() * 1.8;
      const y = line(at) + 3 + random() * 2.5;
      const height = 3 + 5 * random();
      const lean = 1 + (random() - 0.5) * 4;
      brush.stroke(
        [at, y, at + lean * 0.3, y - height * 0.5, at + lean, y - height],
        1,
        lighten(blade, (random() - 0.5) * 0.08),
        {relief: 0, taper: 0.8},
      );
    }
  };
  const stand = (offset: number): [number, number] => [
    x + offset,
    line(x + offset) + 1.5,
  ];
  if (painting.people === 'one') {
    const [px, py] = stand(0);
    draw({x: px, y: py, height: 68, coat: NIGHT_BLUE, hair: BROWN_HAIR, scarf: SCARF, tilt: towards * 0.5});
    grass(9);
    return;
  }
  if (painting.people === 'two') {
    const [ax, ay] = stand(-8.2);
    const [bx, by] = stand(8.6);
    draw({x: bx, y: by, height: 62, coat: BRICK, hair: BROWN_HAIR, tilt: -1});
    draw({x: ax, y: ay, height: 68, coat: NIGHT_BLUE, hair: DARK_HAIR, scarf: SCARF, tilt: 1, right: [0.33, 0.6]});
    grass(17);
    return;
  }
  const [ax, ay] = stand(-19);
  const [bx, by] = stand(19);
  const [cx, cy] = stand(0);
  draw({x: ax, y: ay, height: 68, coat: NIGHT_BLUE, hair: DARK_HAIR, scarf: SCARF, tilt: 0.4, right: [0.185, 0.36]});
  draw({x: bx, y: by, height: 63, coat: BRICK, hair: BROWN_HAIR, tilt: -0.4, left: [-0.2, 0.385]});
  draw({x: cx, y: cy, height: 38, coat: RAINCOAT, hair: BROWN_HAIR, hood: true, tilt: towards * 0.3, left: [-0.17, 0.65], right: [0.17, 0.645]});
  grass(27);
}
