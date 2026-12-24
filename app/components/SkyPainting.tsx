import {type PointerEvent, useEffect, useMemo, useRef, useState} from 'react';
import {Easel, type PaintingKeys} from '~/lib/sky/paint/canvas';
import {layoutCaption, type CaptionText} from '~/lib/sky/paint/caption';
import {INK, INK_SOFT, PAPER} from '~/lib/sky/paint/colour';
import {captionOf, frameOf, type Painting} from '~/lib/sky/paint/composition';
import {deckle} from '~/lib/sky/paint/deckle';
import {pictureOnly, shrink} from '~/lib/sky/paint/shrink';
import {HALF_WIDTH_DEG} from '~/lib/sky/paint/view';
import type {PaintedParams} from '~/lib/sky/params';
import type {SkySizeKey} from '~/lib/sky/products';
import {useTextMeasure} from '~/lib/sky/useTextMeasure';

/** Typing and arrow keys settle before the brush starts. */
const SETTLE_MS = 160;
/** A finger that moved less than this wanted to scroll or tap. */
const DRAG_FROM_PX = 5;

/**
 * The print as it will be made: the painting on a canvas, the paper with its
 * hand-painted edge and the words over it. While `moving` the canvas shows
 * the flat colours of the hour; at rest it is painted, stroke by stroke.
 * Dragging the picture sideways turns it.
 */
export function SkyPainting({
  example,
  hung,
  keys,
  label,
  moving,
  onPainted,
  onTurn,
  painting,
  params,
  reducedMotion,
  size,
}: {
  /** Picture to show until there is something of their own to paint. */
  example: string | null;
  /** The finished picture's key while it hangs, small, on the wall. */
  hung: string | null;
  keys: PaintingKeys | null;
  label: string;
  moving: boolean;
  onPainted: (picture: string, canvas: HTMLCanvasElement) => void;
  /** Degrees to the right since the drag began, and whether it goes on. */
  onTurn: (degrees: number, going: boolean) => void;
  painting: Painting | null;
  params: PaintedParams;
  reducedMotion: boolean;
  size: SkySizeKey;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const easelRef = useRef<Easel | null>(null);
  const onPaintedRef = useRef(onPainted);
  useEffect(() => {
    onPaintedRef.current = onPainted;
  }, [onPainted]);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const easel = new Easel(canvas, (picture) =>
      onPaintedRef.current(picture, canvas),
    );
    easelRef.current = easel;
    return () => {
      easel.dispose();
      easelRef.current = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const easel = easelRef.current;
    if (!canvas || !easel || !painting || !keys) return;
    if (moving) {
      const frame = window.requestAnimationFrame(() => {
        fit(canvas, painting);
        easel.sketch(painting);
        setStarted(true);
      });
      return () => window.cancelAnimationFrame(frame);
    }
    const timer = window.setTimeout(() => {
      fit(canvas, painting);
      easel.paint(painting, keys, {instant: reducedMotion});
      setStarted(true);
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [keys, moving, painting, reducedMotion]);

  // ---- turning ----
  const dragRef = useRef<{id: number; x: number; on: boolean} | null>(null);
  const degreesFor = (event: PointerEvent<HTMLElement>) => {
    const width = event.currentTarget.clientWidth || 1;
    return (((dragRef.current?.x ?? 0) - event.clientX) / width) * HALF_WIDTH_DEG * 2.2;
  };
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.on) onTurn(degreesFor(event), false);
    dragRef.current = null;
  };

  return (
    <div
      className="sky-painting"
      onPointerCancel={endDrag}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        dragRef.current = {id: event.pointerId, x: event.clientX, on: false};
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        if (!drag.on && Math.abs(event.clientX - drag.x) < DRAG_FROM_PX) return;
        if (!drag.on) {
          drag.on = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        onTurn(degreesFor(event), true);
      }}
      onPointerUp={endDrag}
      ref={hostRef}
    >
      {example && !started ? (
        <img
          alt=""
          className="sky-painting-example"
          decoding="async"
          draggable={false}
          height={1144}
          src={example}
          width={1016}
        />
      ) : null}
      <canvas aria-label={label} ref={canvasRef} role="img" />
      {hung && !moving ? (
        <HungCopy
          key={size}
          source={canvasRef.current}
          version={hung}
        />
      ) : null}
      <Sheet params={params} size={size} />
    </div>
  );
}

/** Backing pixels for the size it is shown at, but no more than show. */
function fit(canvas: HTMLCanvasElement, painting: Painting) {
  const shown =
    canvas.closest<HTMLElement>('.sky-preview')?.clientWidth ||
    canvas.clientWidth;
  const wanted = Math.round(shown * Math.min(window.devicePixelRatio || 1, 2.5));
  const width = Math.min(1152, Math.max(720, wanted));
  const height = Math.round((width * painting.height) / painting.width);
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
}

/** The paper around the painting, with the words under it. */
function Sheet({params, size}: {params: PaintedParams; size: SkySizeKey}) {
  const {lat, lon, land} = params;
  const measure = useTextMeasure();
  const {width, height, box, landSeed} = useMemo(
    () => frameOf({lat, lon, land}, size),
    [land, lat, lon, size],
  );
  const paper = useMemo(() => {
    const edge = deckle(box, landSeed);
    let d = `M0 0H${width}V${height}H0ZM`;
    for (let i = 0; i < edge.length; i += 2) {
      d += `${i ? 'L' : ''}${edge[i].toFixed(1)} ${edge[i + 1].toFixed(1)}`;
    }
    return `${d}Z`;
  }, [box, height, landSeed, width]);
  const words = layoutCaption(captionOf(params, height), width, measure);
  return (
    <svg
      aria-hidden="true"
      className="sky-painting-sheet"
      viewBox={`0 0 ${width} ${height}`}
    >
      <path d={paper} fill={PAPER} fillRule="evenodd" />
      {words.title.map((line) => (
        <Words fill={INK} key={line.y} line={line} />
      ))}
      {words.lines.map((line) => (
        <Words fill={INK_SOFT} key={line.y} line={line} />
      ))}
      <Words fill={INK_SOFT} line={words.credit} opacity={0.75} />
    </svg>
  );
}

function Words({
  fill,
  line,
  opacity,
}: {
  fill: string;
  line: CaptionText;
  opacity?: number;
}) {
  return (
    <text
      fill={fill}
      fontSize={line.size}
      fontStyle={line.style === 'italic' ? 'italic' : undefined}
      letterSpacing={line.tracking || undefined}
      opacity={opacity}
      textAnchor="middle"
      // The last letter's own spacing would pull a centred line to the left.
      x={line.x + line.tracking / 2}
      y={line.y}
    >
      {line.text}
    </text>
  );
}

/** A small copy of the finished picture, for the strip phones keep. */
export function SkyPaintingThumb({
  example,
  painting,
  source,
  version,
}: {
  example: string;
  painting: Painting | null;
  source: HTMLCanvasElement | null;
  /** Changes when the source has been painted again. */
  version: string | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = Boolean(painting && source && version);
  useEffect(() => {
    if (!ref.current || !painting || !source || !version) return;
    shrink(source, ref.current, pictureOnly(painting, source.width));
    // The painting on the canvas is the one of `version`, not every new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, source, version]);
  return shown ? (
    <canvas aria-hidden="true" height={180} ref={ref} width={144} />
  ) : (
    <img alt="" src={example} />
  );
}

/**
 * The finished picture at the size it hangs on the wall. Scaled down by CSS,
 * the canvas turns to grain; this copy lies over it.
 */
function HungCopy({
  source,
  version,
}: {
  source: HTMLCanvasElement | null;
  version: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const copy = ref.current;
    if (!copy || !source) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
    copy.width = Math.max(1, Math.round(copy.clientWidth * ratio));
    copy.height = Math.max(1, Math.round(copy.clientHeight * ratio));
    shrink(source, copy, [0, 0, source.width, source.height]);
  }, [source, version]);
  return <canvas aria-hidden="true" ref={ref} />;
}
