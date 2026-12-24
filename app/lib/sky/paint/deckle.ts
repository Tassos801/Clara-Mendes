/** The edge of the paint: straight, but drawn by a hand, not a ruler. */
import type {Box} from './composition.ts';
import {noiseFrom} from './random.ts';

/** Closed outline around `box`, flat [x, y, …]; `seed` is the landSeed. */
export function deckle(box: Box, seed: number) {
  const noise = noiseFrom(seed ^ 7);
  const out: number[] = [];
  let run = 0;
  const side = (x0: number, y0: number, x1: number, y1: number) => {
    const length = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.round(length / 5.4);
    const nx = (y1 - y0) / length;
    const ny = -(x1 - x0) / length;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const off =
        (noise(run / 26, 1) - 0.5) * 3 + (noise(run / 5, 2) - 0.5) * 1.1;
      run += length / steps;
      out.push(x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off);
    }
  };
  side(box.x0, box.y0, box.x1, box.y0);
  side(box.x1, box.y0, box.x1, box.y1);
  side(box.x1, box.y1, box.x0, box.y1);
  side(box.x0, box.y1, box.x0, box.y0);
  return out;
}
