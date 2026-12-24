/**
 * Small marks drawn with the brush (app/styles/ink.css). They say nothing a
 * reader needs, so they are hidden from screen readers.
 */
export function InkArrow({to = 'right'}: {to?: 'right' | 'left' | 'down'}) {
  return <span aria-hidden="true" className={`ink-arrow ink-arrow--${to}`} />;
}

export function InkTick() {
  return <span aria-hidden="true" className="ink-tick" />;
}
