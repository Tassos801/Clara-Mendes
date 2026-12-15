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
      <p className="eyebrow">Complete the set</p>
      <h2 id="home-set-title">{set.name}</h2>

      <ul className="home-set-pieces">
        {set.members.map((member, index) => {
          const variant = built.variants[index];
          const picture = member.image ? (
            <Image
              data={member.image}
              alt={member.image.altText || member.title}
              aspectRatio="1/1"
              loading="lazy"
              sizes="(max-width: 720px) 30vw, 140px"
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
              <span className="home-set-piece">{member.piece}</span>
              <span className="home-set-piece-price">
                {formatMoney(variant.price)}
              </span>
            </li>
          );
        })}
      </ul>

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

      <style suppressHydrationWarning>{homeSetCss}</style>
    </section>
  );
}

const homeSetCss = `
.home-set {
  display: grid;
  gap: 12px;
  margin-top: 6px;
  padding: clamp(16px, 2.2vw, 22px);
  border: 1px solid rgba(38, 35, 31, 0.15);
  border-radius: 14px;
  scroll-margin-top: 110px;
}

.home-set h2 {
  margin: 0;
  font: 400 clamp(1.3rem, 2.2vw, 1.6rem)/1.15 var(--serif);
  letter-spacing: -0.02em;
}

.home-set-pieces {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
}

.home-set-pieces li {
  display: grid;
  gap: 2px;
  font-size: var(--text-sm);
}

.home-set-pieces a {
  display: block;
}

.home-set-pieces img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1;
  object-fit: cover;
  border-radius: 10px;
  margin-bottom: 4px;
}

.home-set-piece {
  font-weight: 600;
}

.home-set-piece-price {
  opacity: 0.75;
  font-variant-numeric: tabular-nums;
}

.home-set-choice {
  display: grid;
  gap: 6px;
  font-size: var(--text-sm);
}

.home-set-choice select {
  font: inherit;
  color: inherit;
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid rgba(38, 35, 31, 0.3);
  border-radius: 10px;
  background: transparent;
}

.home-set-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
  margin: 4px 0 0;
  font-variant-numeric: tabular-nums;
}

.home-set-price strong {
  font-size: 1.45rem;
  font-weight: 600;
}

.home-set-price s {
  opacity: 0.65;
}

.home-set-saving {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(63, 98, 18, 0.12);
  color: #2f4a0e;
  font-size: var(--text-sm);
  font-weight: 600;
}

.home-set-note {
  margin: 0;
  font-size: var(--text-xs);
  line-height: 1.5;
  opacity: 0.8;
}
`;
