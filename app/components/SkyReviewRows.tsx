import {compassWord} from '~/lib/sky/paint/view';
import {
  formatSkyDate,
  SKY_LAND_LABELS,
  SKY_PEOPLE_LABELS,
  type PaintedParams,
} from '~/lib/sky/params';
import {
  SKY_FINISH_LABELS,
  SKY_SIZES,
  type SkyFinish,
  type SkySizeKey,
} from '~/lib/sky/products';

/** Everything about the print the customer is about to buy, in words. */
export function SkyReviewRows({
  finish,
  params,
  price,
  size,
}: {
  finish: SkyFinish;
  params: PaintedParams;
  price: string | null;
  size: SkySizeKey;
}) {
  const rows: Array<[string, string]> = [
    ...(params.title ? [['Title', params.title] as [string, string]] : []),
    ['Place', params.place],
    ['Date', formatSkyDate(params)],
    [
      'Picture',
      `${SKY_LAND_LABELS[params.land]}, looking ${compassWord(params.facing)}`,
    ],
    ['Figures', SKY_PEOPLE_LABELS[params.people]],
    ['Size', SKY_SIZES[size].label],
    ['Finish', SKY_FINISH_LABELS[finish]],
    ...(price ? [['Price', price] as [string, string]] : []),
  ];
  return (
    <dl>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
