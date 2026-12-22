import {
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {AddToCartButton} from '~/components/AddToCartButton';
import {useAside} from '~/components/Aside';
import {BlackFridayProductLine} from '~/components/BlackFridayProductLine';
import {ProductPrice} from '~/components/ProductPrice';
import {
  SkyConfigurator,
  type SkyConfiguratorStatus,
} from '~/components/SkyConfigurator';
import {
  VariantOptions,
  type VariantOptionsProduct,
} from '~/components/VariantOptions';
import {DeliveryCountryNote} from './DeliveryCountryNote';
import {nothingShipsHere} from '~/lib/deliveryReach';
import {DELIVERY_COUNTRIES} from '~/lib/markets';
import {formatMoney, type MoneyAmount} from '~/lib/money';
import {selectedOptionsSummary} from '~/lib/variantOptions';
import {
  GIFT_NOTE_KEY,
  GIFT_NOTE_MAX,
  GIFT_NOTE_MAX_LINES,
  giftNoteTooManyLines,
  normaliseGiftNote,
} from '~/lib/sky/gift';
import {
  formatSkyDate,
  SKY_DETAIL_LABELS,
  SKY_LAYOUT_LABELS,
  SKY_THEME_LABELS,
  toCartAttributes,
  type SkyThemeId,
  unprintableCharacters,
} from '~/lib/sky/params';
import {
  SKY_FINISH_LABELS,
  SKY_SIZES,
  skyFinishFromOptions,
  skySizeFromOptions,
} from '~/lib/sky/products';
import {DISPATCH_WINDOW_BUSINESS_DAYS} from '~/lib/storefrontBasics';

export type StudioVariant = {
  id: string;
  title: string;
  availableForSale: boolean;
  /** Sellable in the default market, not shipped to this buyer. */
  outOfReach?: boolean;
  price: MoneyAmount;
  compareAtPrice?: MoneyAmount | null;
  selectedOptions: Array<{name: string; value: string}>;
  sku?: string | null;
  barcode?: string | null;
  image?: {url: string; altText?: string | null} | null;
  product?: {handle: string; title: string};
};

export type StudioProduct = VariantOptionsProduct & {
  id: string;
  title: string;
  vendor?: string | null;
  featuredImage?: {url: string; altText?: string | null} | null;
  variants: {nodes: StudioVariant[]};
};

const EMPTY_SKY_STATUS: SkyConfiguratorStatus = {
  nextRequired: 'place',
  params: null,
  preview: 'example',
};

/**
 * The buying half of the Your Sky page: the guided configurator (preview,
 * personalise, style) and the purchase panel (size and finish, review, buy)
 * in the same composition the product page uses, on the page's own stage.
 * Personalisation is released exactly as on the product page — only once
 * the rendered preview matches the input — and the cart line carries the
 * same signed attributes, so nothing downstream (cart action, webhook, PDF,
 * Prodigi) can tell the two pages apart.
 */
export function SkyStudio({
  basePath,
  countryCode,
  deliveryCountry,
  eyebrow,
  heading,
  note,
  product,
  selectedVariant,
  theme,
}: {
  basePath: string;
  countryCode: string;
  /** The buyer's country as a phrase: "the United States". */
  deliveryCountry: string;
  eyebrow: string;
  heading: string;
  note: string;
  product: StudioProduct;
  selectedVariant: StudioVariant | null;
  theme: SkyThemeId;
}) {
  const {open} = useAside();
  const openCart = useCallback(() => open('cart'), [open]);
  const [skyStatus, setSkyStatus] =
    useState<SkyConfiguratorStatus>(EMPTY_SKY_STATUS);
  const skyParams = skyStatus.params;
  const introRef = useRef<HTMLDivElement>(null);
  const [showSticky, setShowSticky] = useState(false);
  const [giftNote, setGiftNote] = useState('');
  // The slip is set in the same fonts as the map, and leaves out what they
  // can't print (emoji, CJK, …); say so before checkout, not on paper.
  const unprintableInNote = unprintableCharacters(giftNote.replace(/\s/g, ' '));
  const noteTooLong = giftNoteTooManyLines(giftNote);

  const skySize = skySizeFromOptions(selectedVariant?.selectedOptions);
  const skyFinish = skyFinishFromOptions(selectedVariant?.selectedOptions);
  // The gift note rides beside the artwork attributes; the cart action
  // normalises and signs it separately, so it never touches `_sig`.
  const attributes = useMemo(() => {
    if (!skyParams) return undefined;
    const note = normaliseGiftNote(giftNote);
    return note
      ? [...toCartAttributes(skyParams), {key: GIFT_NOTE_KEY, value: note}]
      : toCartAttributes(skyParams);
  }, [giftNote, skyParams]);
  const purchaseBlocked = !selectedVariant?.availableForSale || !skyParams;
  const price = selectedVariant ? formatMoney(selectedVariant.price) : null;
  const available = Boolean(selectedVariant?.availableForSale && price);
  // A framed print doesn't reach every country the unframed one does.
  const notShippedHere = Boolean(!available && selectedVariant?.outOfReach);
  // No map ships to the buyer: say so before they design one.
  const shipsNowhereHere = nothingShipsHere(product.variants.nodes);
  const choosing = !skyParams && !shipsNowhereHere;
  const unavailableLabel = notShippedHere
    ? `Doesn't ship to ${deliveryCountry}`
    : 'Unavailable';
  const buttonLabel = available ? `Add to cart · ${price}` : unavailableLabel;
  const stickyLabel = available
    ? `Add · ${price}`
    : notShippedHere
      ? "Doesn't ship here"
      : 'Unavailable';
  const stickyOptions = selectedOptionsSummary(
    selectedVariant?.selectedOptions,
  );
  // Until the preview is ready the primary action walks the customer to the
  // next required field instead of offering a disabled button.
  const pendingAction =
    skyStatus.nextRequired === 'place'
      ? {href: '#sky-place', label: 'Choose a place'}
      : skyStatus.nextRequired === 'date'
        ? {href: '#sky-date', label: 'Choose a date'}
        : {href: '#sky-preview', label: 'Check your preview'};

  // A bare anchor does nothing when the hash already matches (a second tap,
  // or after "View" on the preview strip), so scroll explicitly and focus the
  // field; the href stays as the no-JS fallback.
  const goToPending = (event: MouseEvent<HTMLAnchorElement>) => {
    const target = document.querySelector<HTMLElement>(pendingAction.href);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({block: 'start'});
    if (target instanceof HTMLInputElement) {
      target.focus({preventScroll: true});
    }
  };

  const lines = useMemo(
    () =>
      selectedVariant
        ? [
            {
              merchandiseId: selectedVariant.id,
              quantity: 1,
              selectedVariant,
              ...(attributes ? {attributes} : {}),
            },
          ]
        : [],
    [attributes, selectedVariant],
  );
  const analytics = useMemo(
    () => ({
      products: selectedVariant
        ? [
            {
              productGid: product.id,
              variantGid: selectedVariant.id,
              name: product.title,
              variantName: selectedVariant.title,
              brand: product.vendor || 'Clara Mendes',
              price: selectedVariant.price.amount,
              currency: selectedVariant.price.currencyCode,
              quantity: 1,
              category: product.productType || undefined,
              sku: selectedVariant.sku || undefined,
            },
          ]
        : [],
    }),
    [
      product.id,
      product.productType,
      product.title,
      product.vendor,
      selectedVariant,
    ],
  );

  useEffect(() => {
    const target = introRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setShowSticky(
          !entry.isIntersecting && entry.boundingClientRect.top < 0,
        ),
      {threshold: 0},
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className="your-sky-studio"
      id="design"
      aria-labelledby="your-sky-studio-heading"
    >
      <div className="your-sky-studio-stage product-detail-layout product-detail-layout--sky">
        <SkyConfigurator
          finish={skyFinish}
          initialTheme={theme}
          onStatus={setSkyStatus}
          size={skySize}
        />
        <div className="product-purchase-panel">
          <div className="product-purchase-intro" ref={introRef}>
            <p className="eyebrow">{eyebrow}</p>
            <h2 id="your-sky-studio-heading">{heading}</h2>
            <p className="product-lede">{note}</p>
            {selectedVariant ? (
              <ProductPrice
                price={selectedVariant.price}
                compareAtPrice={selectedVariant.compareAtPrice}
              />
            ) : null}
            {selectedVariant?.availableForSale ? (
              <BlackFridayProductLine
                handle={product.handle}
                productType={product.productType}
                variantTitle={selectedVariant.title}
              />
            ) : null}
            <div
              className="product-availability-row"
              aria-label="Purchase status"
            >
              <span
                className={`product-availability-chip ${
                  selectedVariant?.availableForSale
                    ? 'is-available'
                    : 'is-unavailable'
                }`}
              >
                {selectedVariant?.availableForSale
                  ? 'Made to order'
                  : notShippedHere
                    ? 'Not shipped here'
                    : 'Unavailable'}
              </span>
              <span>
                Dispatched in {DISPATCH_WINDOW_BUSINESS_DAYS} business days
              </span>
              {/* Personalised orders are non-returnable under the refund
                  policy; only its damaged/defective promise applies. */}
              <span>Free replacement or refund if damaged</span>
            </div>
          </div>

          <section
            aria-labelledby="your-sky-options-heading"
            className="sky-product-options-stage"
          >
            <p className="sky-stage-heading" id="your-sky-options-heading">
              <span>3</span> Size and finish
            </p>
            <VariantOptions
              basePath={basePath}
              product={product}
              selectedVariant={selectedVariant}
            />
          </section>

          {skyParams ? (
            <section
              className="sky-review"
              aria-labelledby="your-sky-review-heading"
            >
              <p className="sky-stage-heading" id="your-sky-review-heading">
                <span>4</span> Review and buy
              </p>
              <dl>
                <div>
                  <dt>Style</dt>
                  <dd>{SKY_THEME_LABELS[skyParams.theme]}</dd>
                </div>
                <div>
                  <dt>Layout</dt>
                  <dd>{SKY_LAYOUT_LABELS[skyParams.layout]}</dd>
                </div>
                {skyParams.details.length ? (
                  <div>
                    <dt>Details</dt>
                    <dd>
                      {skyParams.details
                        .map((d) => SKY_DETAIL_LABELS[d])
                        .join(' · ')}
                    </dd>
                  </div>
                ) : null}
                {skyParams.title ? (
                  <div>
                    <dt>Title</dt>
                    <dd>{skyParams.title}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Place</dt>
                  <dd>{skyParams.place}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>{formatSkyDate(skyParams)}</dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>{SKY_SIZES[skySize].label}</dd>
                </div>
                <div>
                  <dt>Finish</dt>
                  <dd>{SKY_FINISH_LABELS[skyFinish]}</dd>
                </div>
                {price ? (
                  <div>
                    <dt>Price</dt>
                    <dd>{price}</dd>
                  </div>
                ) : null}
              </dl>
              <div className="sky-gift-note">
                <label htmlFor="sky-gift-note">
                  Gift note <em>(optional)</em>
                </label>
                <textarea
                  aria-describedby={
                    unprintableInNote.length ? 'sky-gift-note-warning' : undefined
                  }
                  id="sky-gift-note"
                  maxLength={GIFT_NOTE_MAX}
                  onChange={(event) => setGiftNote(event.target.value)}
                  placeholder="For Anna — the sky the night we met."
                  rows={3}
                  value={giftNote}
                />
                <p>
                  <span>
                    Printed on a card inside the parcel, never on the artwork.
                    No prices inside.
                  </span>
                  <span aria-live="polite">
                    {[...giftNote].length}/{GIFT_NOTE_MAX}
                  </span>
                </p>
                {noteTooLong ? (
                  <p className="sky-gift-note-warning" role="status">
                    The card holds {GIFT_NOTE_MAX_LINES} lines. Anything after
                    line {GIFT_NOTE_MAX_LINES} will be left out.
                  </p>
                ) : null}
                {unprintableInNote.length ? (
                  <p
                    className="sky-gift-note-warning"
                    id="sky-gift-note-warning"
                    role="status"
                  >
                    {unprintableInNote.map((ch) => `“${ch}”`).join(' ')}{' '}
                    can’t be printed on the card and will be left out.
                  </p>
                ) : null}
              </div>
              <p>
                We print exactly this artwork. Screen colour and natural wood
                grain can vary slightly.
              </p>
            </section>
          ) : null}

          <div className="product-buy-box">
            {choosing ? (
              <a
                className="primary-button full-width"
                href={pendingAction.href}
                onClick={goToPending}
              >
                {pendingAction.label}
              </a>
            ) : (
              <AddToCartButton
                analytics={analytics}
                className="primary-button full-width"
                disabled={purchaseBlocked}
                lines={lines}
                onSuccess={openCart}
                pendingChildren="Adding…"
              >
                {buttonLabel}
              </AddToCartButton>
            )}
            {shipsNowhereHere ? (
              <DeliveryCountryNote
                choices={DELIVERY_COUNTRIES}
                countryCode={countryCode}
                countryPhrase={deliveryCountry}
                redirectTo={basePath}
              />
            ) : null}
          </div>

          <ul className="product-assurance-list" aria-label="Order reassurance">
            <li>
              <span aria-hidden />
              Printed to order; tracking details are emailed after dispatch.
            </li>
            <li>
              <span aria-hidden />
              Your place, date, style and title travel with the order and are
              checked before printing.
            </li>
          </ul>
        </div>
      </div>

      <div
        aria-hidden={showSticky ? undefined : true}
        aria-label="Quick purchase"
        className={`sticky-atc-bar ${showSticky ? 'is-visible' : ''}`}
        role="region"
        {...(showSticky ? {} : {inert: ''})}
      >
        <div className="sticky-atc-info">
          <div>
            <p className="sticky-atc-title">{product.title}</p>
            {price ? (
              <p className="sticky-atc-price">
                {stickyOptions ? (
                  <span className="sticky-atc-options">{stickyOptions}</span>
                ) : null}
                {price}
              </p>
            ) : null}
          </div>
        </div>
        {choosing ? (
          <a
            className="primary-button sticky-atc-button"
            href={pendingAction.href}
            onClick={goToPending}
          >
            {pendingAction.label}
          </a>
        ) : (
          <AddToCartButton
            analytics={analytics}
            className="primary-button sticky-atc-button"
            disabled={purchaseBlocked}
            lines={lines}
            onSuccess={openCart}
            pendingChildren="Adding…"
          >
            {stickyLabel}
          </AddToCartButton>
        )}
      </div>
    </section>
  );
}
