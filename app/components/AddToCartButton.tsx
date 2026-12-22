import {CartForm, type OptimisticCartLineInput} from '@shopify/hydrogen';
import {useCallback, useEffect, useRef} from 'react';
import {CartFormError} from '~/components/CartFormError';
import {useMarketingConsent} from '~/hooks/useMarketingConsent';
import {getCartFormErrorMessages} from '~/lib/cartFormErrors';
import {showCartNotice} from '~/lib/cartNotice';
import {
  getSerializedMarketingAttribution,
  marketingAttributionValueForConsent,
  MARKETING_ATTRIBUTION_INPUT_NAME,
} from '~/lib/marketingAttribution';

type CartFetcher = {
  data?: unknown;
  state: string;
};

export function AddToCartButton({
  analytics,
  ariaLabel,
  className,
  children,
  disabled,
  lines,
  onSettled,
  onSuccess,
  pendingChildren,
  showErrors = true,
}: {
  analytics?: unknown;
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
  disabled?: boolean;
  lines: Array<OptimisticCartLineInput>;
  /** Called with the action response after every submit, success or not. */
  onSettled?: (data: unknown) => void;
  onSuccess?: () => void;
  pendingChildren?: React.ReactNode;
  /** False where there is no room beside the button: the notice shows it. */
  showErrors?: boolean;
}) {
  return (
    <CartForm route="/cart" inputs={{lines}} action={CartForm.ACTIONS.LinesAdd}>
      {(fetcher) => (
        <AddToCartButtonContent
          analytics={analytics}
          ariaLabel={ariaLabel}
          className={className}
          disabled={disabled}
          fetcher={fetcher}
          onSettled={onSettled}
          onSuccess={onSuccess}
          pendingChildren={pendingChildren}
          showErrors={showErrors}
        >
          {children}
        </AddToCartButtonContent>
      )}
    </CartForm>
  );
}

function AddToCartButtonContent({
  analytics,
  ariaLabel,
  children,
  className,
  disabled,
  fetcher,
  onSettled,
  onSuccess,
  pendingChildren,
  showErrors,
}: {
  analytics?: unknown;
  ariaLabel?: string;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  fetcher: CartFetcher;
  onSettled?: (data: unknown) => void;
  onSuccess?: () => void;
  pendingChildren?: React.ReactNode;
  showErrors: boolean;
}) {
  const wasSubmitting = useRef(false);
  const attributionInputRef = useRef<HTMLInputElement>(null);
  const marketingConsent = useMarketingConsent();
  const isBusy = fetcher.state !== 'idle';
  const refreshMarketingAttribution = useCallback(() => {
    if (attributionInputRef.current) {
      attributionInputRef.current.value = marketingAttributionValueForConsent(
        marketingConsent,
        () => getSerializedMarketingAttribution(true),
      );
    }
  }, [marketingConsent]);

  useEffect(() => {
    refreshMarketingAttribution();
  }, [refreshMarketingAttribution]);

  useEffect(() => {
    if (fetcher.state !== 'idle') {
      wasSubmitting.current = true;
      return;
    }

    if (!wasSubmitting.current || fetcher.data === undefined) return;

    wasSubmitting.current = false;
    onSettled?.(fetcher.data);

    const [message] = getCartFormErrorMessages(fetcher.data);
    if (!message) {
      onSuccess?.();
    } else if (!showErrors) {
      showCartNotice(message);
    }
  }, [
    analytics,
    fetcher.data,
    fetcher.state,
    onSettled,
    onSuccess,
    showErrors,
  ]);

  return (
    <>
      <input name="analytics" type="hidden" value={JSON.stringify(analytics)} />
      <input
        name={MARKETING_ATTRIBUTION_INPUT_NAME}
        type="hidden"
        defaultValue=""
        ref={attributionInputRef}
      />
      {/* Busy uses aria-disabled, not disabled: a disabled button drops
          keyboard focus to <body>, so closing the cart drawer afterwards
          would send the shopper back to the top of the page. */}
      <button
        aria-busy={isBusy}
        aria-disabled={isBusy || undefined}
        aria-label={ariaLabel}
        className={className}
        type="submit"
        disabled={disabled}
        onClick={(event) => {
          if (isBusy) {
            event.preventDefault();
            return;
          }
          refreshMarketingAttribution();
        }}
        onPointerDown={refreshMarketingAttribution}
      >
        {isBusy && pendingChildren ? pendingChildren : children}
      </button>
      {showErrors ? <CartFormError data={fetcher.data} /> : null}
    </>
  );
}
