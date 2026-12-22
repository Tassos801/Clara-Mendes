import assert from 'node:assert/strict';
import test from 'node:test';
import {skyPositions} from '../app/lib/sky/astro.ts';
import {describeSkyScene, moonPhaseName} from '../app/lib/sky/describe.ts';
import {validateSkyParams} from '../app/lib/sky/params.ts';
import {projectAltAz} from '../app/lib/sky/projection.ts';
import {computeSky} from '../app/lib/sky/scene.ts';
import {localToUtc} from '../app/lib/sky/time.ts';

const NO_STARS = {stars: [], lines: [], names: []};

test('moon phases are named from the lit fraction and direction', () => {
  assert.equal(moonPhaseName(0.01, true), 'New moon');
  assert.equal(moonPhaseName(0.2, true), 'Waxing crescent moon');
  assert.equal(moonPhaseName(0.2, false), 'Waning crescent moon');
  assert.equal(moonPhaseName(0.5, true), 'First-quarter moon');
  assert.equal(moonPhaseName(0.5, false), 'Last-quarter moon');
  assert.equal(moonPhaseName(0.8, true), 'Waxing gibbous moon');
  assert.equal(moonPhaseName(0.8, false), 'Waning gibbous moon');
  assert.equal(moonPhaseName(0.99, false), 'Full moon');
});

test('the scene line reads moon, then planets, joined naturally', () => {
  const moon = {x: 0, y: 0, r: 1, phaseFraction: 0.8, litRight: true};
  const planet = (name) => ({x: 0, y: 0, r: 1, name});
  assert.equal(
    describeSkyScene({moon, planets: [planet('Jupiter'), planet('Saturn')]}),
    'Waxing gibbous moon · Jupiter and Saturn above the horizon',
  );
  assert.equal(
    describeSkyScene(
      {moon, planets: [planet('Venus'), planet('Mars'), planet('Jupiter')]},
    ),
    'Waxing gibbous moon · Venus, Mars and Jupiter above the horizon',
  );
  assert.equal(
    describeSkyScene({moon: null, planets: []}),
    'Moon below the horizon · no planets in view',
  );
});

test('the Moon is lit on the side the Sun is on, in both hemispheres', () => {
  // North is up and west on the right on every map we draw, so the bright
  // side does not swap south of the equator.
  const disc = {cx: 0, cy: 0, r: 1};
  const vector = ({alt, az}) => {
    const [a, z] = [(alt * Math.PI) / 180, (az * Math.PI) / 180];
    return [Math.cos(a) * Math.cos(z), Math.cos(a) * Math.sin(z), Math.sin(a)];
  };
  let checked = 0;
  for (const [lat, lon, tz] of [
    [48.8566, 2.3522, 'Europe/Paris'],
    [-33.8688, 151.2093, 'Australia/Sydney'],
    [-54.8019, -68.303, 'America/Argentina/Ushuaia'],
  ]) {
    for (let day = 1; day <= 28; day += 3) {
      const {params} = validateSkyParams({
        date: `2019-06-${String(day).padStart(2, '0')}`,
        time: '18:30', lat, lon, tz, place: 'Test', title: '', theme: 'linen',
      });
      const {moon} = computeSky({params, size: '8x10', catalog: NO_STARS});
      if (!moon || moon.phaseFraction < 0.03 || moon.phaseFraction > 0.97) continue;
      const {moon: m, sun} = skyPositions({
        date: localToUtc(params.date, params.time, tz), lat, lon, catalog: NO_STARS,
      });
      // One small step from the Moon towards the Sun, drawn on the map.
      const [from, to] = [vector(m), vector(sun)];
      const step = from.map((c, i) => c + 0.01 * to[i]);
      const length = Math.hypot(...step);
      const next = projectAltAz(
        (Math.asin(step[2] / length) * 180) / Math.PI,
        (Math.atan2(step[1], step[0]) * 180) / Math.PI,
        disc,
      );
      assert.equal(
        moon.litRight,
        next.x > projectAltAz(m.alt, m.az, disc).x,
        `${tz} ${params.date}`,
      );
      checked += 1;
    }
  }
  assert.ok(checked > 6, `only ${checked} moons above the horizon`);
});
