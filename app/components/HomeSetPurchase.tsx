import {Image} from '@shopify/hydrogen';
import {useMemo, useState} from 'react';
import {Link} from 'react-router';
import {AddToCartButton} from '~/components/AddToCartButton';
import {useAside} from '~/components/Aside';
import {
  buyableVariants,
  HOME_SET_ANCHOR,
  HOME_SET_RULE_LINE,
  homeSetPurchase,
  variantLabel,
  type HomeSetData,
} from '~/lib/homeSetPricing';
import {formatMoney} from '~/lib/money';
import {wallSetPartialAddCount} from '~/lib/wallSets';

/**
 * "Complete the set": the throw, the cushion and the mug of one artwork,
 * added as three ordinary cart lines in one submit. The saving is Shopify's
 * automatic discount (app/lib/homeSetPricing.ts mirrors it); the block
 * shows what the cart will charge and states the rule as it is.
 */
export function HomeSetPurchase({
  currentHandle,
  set,
}: {
  currentHandle: string;
  set: HomeSetData;
}) {
  const {open} = useAside();
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // Pieces that reached the cart when one sold out since the page was
  // cached; the sold-out piece is named by the form error.
  const [partialAdded, setPartialAdded] = useState<number | null>(null);
  const built = useMemo(
    () => homeSetPurchase(set.members, chosen),
    [set.members, chosen],
  );
  const analytics = useMemo(() => {
    if (!built) return undefined;
    return {
      products: set.members.map((member, index) => {
        const variant = built.variants[index];
        return {
          productGid: member.id,
          variantGid: variant.id,
          name: member.title,
          variantName: variantLabel(variant) || member.piece,
          brand: member.vendor || 'Clara Mendes',
          price: variant.price.amount,
          currency: variant.price.currencyCode,
          quantity: 1,
          category: member.productType || undefined,
        };
      }),
    };
  }, [built, set.members]);

  if (!built) return null;
  const count = set.members.length;

  return (
    <section
      className="home-set"
      id={HOME_SET_ANCHOR}
      aria-labelledby="home-set-title"
    >
      <ul className="home-set-pieces">
        {set.members.map((member, index) => {
          const variant = built.variants[index];
          const picture = member.image ? (
            <Image
              data={member.image}
              alt={member.image.altText || member.title}
              aspectRatio="1/1"
              loading="lazy"
              sizes="(max-width: 720px) 32vw, 290px"
            />
          ) : null;
          return (
            <li key={member.handle}>
              {member.handle === currentHandle ? (
                picture
              ) : (
                <Link
                  to={`/products/${member.handle}`}
                  prefetch="intent"
                  aria-label={member.title}
                >
                  {picture}
                </Link>
              )}
              <p className="home-set-piece">
                <span>{member.piece}</span>{' '}
                <span className="home-set-piece-price">
                  {formatMoney(variant.price)}
                </span>
              </p>
            </li>
          );
        })}
      </ul>

      <div className="home-set-offer">
        <p className="eyebrow">Complete the set</p>
        <h2 id="home-set-title">{set.name}</h2>

        {set.members.map((member, index) => {
          const options = buyableVariants(member);
          if (options.length < 2) return null;
          const id = `home-set-${member.handle}`;
          return (
            <label className="home-set-choice" htmlFor={id} key={member.handle}>
              <span>{member.piece}</span>
              <select
                id={id}
                value={built.variants[index].id}
                onChange={(event) => {
                  setChosen((current) => ({
                    ...current,
                    [member.handle]: event.target.value,
                  }));
                  setPartialAdded(null);
                }}
              >
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {variantLabel(option)}
                  </option>
                ))}
              </select>
            </label>
          );
        })}

        <p className="home-set-price" aria-live="polite">
          <strong>{formatMoney(built.price.total)}</strong>
          <s>
            <span className="sr-only">Separately </span>
            {formatMoney(built.price.full)}
          </s>
          <span className="home-set-saving">
            Save {formatMoney(built.price.saving)}
          </span>
        </p>

        <AddToCartButton
          analytics={analytics}
          className="primary-button full-width"
          lines={built.lines}
          onSettled={(data) =>
            setPartialAdded(wallSetPartialAddCount(data, built.lines.length))
          }
          onSuccess={() => open('cart')}
          pendingChildren="Adding the set…"
        >
          Add the set
        </AddToCartButton>
        {partialAdded ? (
          <p className="home-set-note" role="status">
            {partialAdded === 1
              ? `Only 1 of the ${count} pieces was added to your cart, so the set saving does not apply yet.`
              : `Only ${partialAdded} of the ${count} pieces were added to your cart, so the set saving does not apply yet.`}
          </p>
        ) : null}
        <p className="home-set-note">{HOME_SET_RULE_LINE}</p>
      </div>

      <style suppressHydrationWarning>{homeSetCss}</style>
    </section>
  );
}

const homeSetCss = `
.home-set {
  --line: 6px;
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr);
  gap: var(--line);
  margin-top: clamp(40px, 4.4vw, 64px);
  padding: 0;
  background: var(--sf-line);
  border: var(--line) solid var(--sf-line);
  scroll-margin-top: calc(var(--header-height) + 14px);
}

.home-set-pieces {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--line);
  list-style: none;
  margin: 0;
  padding: 0;
}

.home-set-pieces li {
  position: relative;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  background: var(--color-tile);
}

.home-set-pieces a {
  display: block;
  height: 100%;
}

.home-set-pieces img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 100%;
  object-fit: cover;
}

.home-set-pieces a:focus-visible {
  outline: 3px solid var(--sf-blue);
  outline-offset: -5px;
}

.home-set-piece {
  position: absolute;
  bottom: 0;
  left: 0;
  margin: 0;
  max-width: 100%;
  padding: 6px 12px 7px 10px;
  background: var(--sf-ground);
  color: var(--color-ink);
  font: 400 var(--text-base)/1.25 var(--serif);
  pointer-events: none;
}

.home-set-piece-price {
  margin-left: 4px;
  color: var(--color-muted);
  font-family: var(--sans);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}

.home-set-offer {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  min-width: 0;
  padding: clamp(20px, 2.4vw, 34px) clamp(18px, 2vw, 32px);
  background: var(--color-paper);
}

.home-set-offer .eyebrow { margin: 0; }

.home-set h2 {
  margin: -8px 0 4px;
  font: 400 clamp(1.6rem, 2.3vw, 2.2rem)/1.08 var(--serif);
  letter-spacing: -0.03em;
  text-wrap: balance;
}

.home-set-choice {
  display: grid;
  gap: 6px;
  font-size: var(--text-sm);
  font-weight: 600;
}

.home-set-choice select {
  font: inherit;
  font-weight: 400;
  color: inherit;
  width: 100%;
  min-height: 48px;
  padding: 8px 12px;
  border: 1.5px solid var(--color-ink);
  border-radius: 0;
  background: transparent;
}

.home-set-choice select:focus-visible {
  outline: 3px solid var(--sf-blue);
  outline-offset: -3px;
}

.home-set-price {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  margin: 4px 0 0;
  font-variant-numeric: tabular-nums;
}

.home-set-price strong {
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.home-set-price s { color: var(--color-muted); }

.home-set-saving {
  padding: 4px 10px;
  background: var(--sf-yellow);
  color: var(--sf-line);
  font-size: var(--text-sm);
  font-weight: 600;
}

.home-set-note {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--text-xs);
  line-height: 1.5;
}

@media (max-width: 980px) {
  .home-set {
    --line: 4px;
    grid-template-columns: minmax(0, 1fr);
    margin-top: 34px;
  }

  .home-set-pieces img { aspect-ratio: 1 / 1; height: auto; }
  .home-set-offer { padding: 16px 14px 18px; }
}

/* Three pictures on a phone: the price under the name. */
@media (max-width: 720px) {
  .home-set-piece { padding: 4px 8px 5px 6px; font-size: var(--text-sm); }
  .home-set-piece-price { display: block; margin: 0; font-size: var(--text-xs); }
}
`;
