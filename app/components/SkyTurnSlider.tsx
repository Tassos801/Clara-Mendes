import {type CSSProperties, useEffect} from 'react';
import {compassWord} from '~/lib/sky/paint/view';

const POINTS: Array<[number, string]> = [
  [0, 'N'],
  [90, 'E'],
  [180, 'S'],
  [270, 'W'],
  [359, 'N'],
];
const KEY_STEP: Record<string, number> = {
  ArrowRight: 5,
  ArrowUp: 5,
  ArrowLeft: -5,
  ArrowDown: -5,
  PageUp: 45,
  PageDown: -45,
};

const turned = (bearing: number) => ((Math.round(bearing) % 360) + 360) % 360;
const at = (bearing: number) =>
  ({'--at': (bearing / 359).toFixed(4)}) as CSSProperties;

/**
 * Which way the picture looks, on a strip of the horizon from north round to
 * north, with the Moon and the Sun marked where they stand.
 */
export function SkyTurnSlider({
  automatic,
  facing,
  moon,
  onAutomatic,
  onChange,
  onScrub,
  sun,
}: {
  /** We chose the direction for them. */
  automatic: boolean;
  facing: number;
  /** Bearing of the Moon and the Sun, or null below the horizon. */
  moon: number | null;
  onAutomatic: () => void;
  onChange: (facing: number) => void;
  onScrub: (active: boolean) => void;
  sun: number | null;
}) {
  useEffect(() => {
    const end = () => onScrub(false);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [onScrub]);
  const word = compassWord(facing);

  return (
    <div className="sky-time sky-turn">
      <div className="sky-time-head">
        <label htmlFor="sky-turn-slider">Looking</label>
        <output aria-hidden="true" htmlFor="sky-turn-slider">
          {word[0].toUpperCase()}
          {word.slice(1)}
        </output>
      </div>
      <div className="sky-time-track">
        {sun === null ? null : (
          <span aria-hidden="true" className="sky-turn-sun" style={at(sun)} />
        )}
        {moon === null ? null : (
          <span aria-hidden="true" className="sky-turn-moon" style={at(moon)} />
        )}
        <input
          aria-describedby="sky-turn-caption"
          aria-valuetext={`Looking ${word}`}
          id="sky-turn-slider"
          max={359}
          min={0}
          onBlur={() => onScrub(false)}
          onChange={(event) => onChange(Number(event.target.value))}
          onKeyDown={(event) => {
            const step = KEY_STEP[event.key];
            if (!step) return;
            event.preventDefault();
            onScrub(true);
            onChange(turned(facing + step));
          }}
          onKeyUp={() => onScrub(false)}
          onPointerDown={() => onScrub(true)}
          step={1}
          type="range"
          value={facing}
        />
      </div>
      <div aria-hidden="true" className="sky-turn-points">
        {POINTS.map(([bearing, letter]) => (
          <span key={bearing} style={at(bearing)}>
            {letter}
          </span>
        ))}
      </div>
      <p className="sky-time-caption" id="sky-turn-caption">
        {automatic ? (
          'The brightest view. Drag the picture to look around.'
        ) : (
          <button
            className="sky-inline-action"
            onClick={onAutomatic}
            type="button"
          >
            Back to the brightest view
          </button>
        )}
      </p>
    </div>
  );
}
