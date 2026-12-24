/**
 * Names the Moon's phase from its illuminated fraction. `waxing` is true
 * when the lit side is growing.
 */
export function moonPhaseName(fraction: number, waxing: boolean): string {
  if (fraction < 0.03) return 'New moon';
  if (fraction >= 0.97) return 'Full moon';
  if (fraction < 0.4) return waxing ? 'Waxing crescent moon' : 'Waning crescent moon';
  if (fraction <= 0.6) return waxing ? 'First-quarter moon' : 'Last-quarter moon';
  return waxing ? 'Waxing gibbous moon' : 'Waning gibbous moon';
}
