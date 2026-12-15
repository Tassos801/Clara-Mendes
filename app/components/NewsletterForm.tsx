import {useEffect, useRef, useState} from 'react';
import {Link, useFetcher, useLocation, useRouteLoaderData} from 'react-router';
import type {loader as rootLoader} from '~/root';
import {BRAND} from '~/content/brand';
import {NEWSLETTER_ACTION, NEWSLETTER_HONEYPOT_FIELD} from '~/lib/newsletter';

type Reply = {ok: boolean; status?: string; error?: string; welcomeCode?: string | null};

const COPY = BRAND.newsletter;

function message(reply: Reply | undefined, code: string | null) {
  if (!reply) return null;
  if (reply.ok) return reply.status === 'already' ? COPY.already : COPY.success(code);
  switch (reply.error) {
    case 'invalid': return COPY.invalid;
    case 'slow-down': return COPY.slowDown;
    case 'disabled': return COPY.disabled;
    default: return COPY.failed;
  }
}

/**
 * Email sign-up, posted to /api/subscribe through a fetcher (JSON reply) or,
 * without JavaScript, as a plain form whose redirect carries ?subscribed=.
 * `footer` is the one-line version on every page, the homepage included;
 * `feature` is a bare form for a page that writes its own lead-in. Copy
 * lives in BRAND.newsletter.
 */
export function NewsletterForm({variant}: {variant: 'footer' | 'feature'}) {
  const fetcher = useFetcher<Reply>();
  const root = useRouteLoaderData<typeof rootLoader>('root');
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const fromRedirect: Reply | undefined =
    params.get('subscribed') === '1'
      ? {ok: true, status: params.get('status') ?? 'subscribed'}
      : params.get('subscribed') === '0'
        ? {ok: false, error: params.get('reason') ?? 'failed'}
        : undefined;
  const reply = fetcher.data ?? fromRedirect;
  // The code arrives only for this subscriber: in the fetcher's reply, or
  // after a no-JS sign-up from the root loader's one-time session read. A
  // hand-typed ?subscribed=1 shows the plain confirmation without a code.
  const code = fetcher.data
    ? (fetcher.data.welcomeCode ?? null)
    : fromRedirect?.ok
      ? (root?.newsletter.welcomeCode ?? null)
      : null;
  // footerLine only checks whether an offer exists, so it never needs the code.
  const offer = root?.newsletter.welcomeOffer ? 'offer' : null;
  const text = message(reply, code);
  const isError = Boolean(reply && !reply.ok);
  const busy = fetcher.state !== 'idle';
  const formRef = useRef<HTMLFormElement>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  useEffect(() => {
    if (fetcher.data?.ok) formRef.current?.reset();
  }, [fetcher.data]);

  const id = `newsletter-${variant}`;
  return (
    <div
      className={`newsletter newsletter--${variant}`}
      id={variant === 'footer' ? 'letters-from-nicosia' : undefined}
    >
      {variant === 'footer' ? (
        <p className="newsletter__line">{COPY.footerLine(offer)}</p>
      ) : null}
      <fetcher.Form ref={formRef} method="post" action={NEWSLETTER_ACTION} className="newsletter__form">
        {/* Only once hydrated: a plain no-JS post must get the ?subscribed= redirect, not JSON. */}
        {hydrated ? <input type="hidden" name="_fetcher" value="1" /> : null}
        <input type="hidden" name="redirectTo" value={location.pathname} />
        <div className="newsletter__trap" aria-hidden="true">
          <label htmlFor={`${id}-${NEWSLETTER_HONEYPOT_FIELD}`}>Website</label>
          <input id={`${id}-${NEWSLETTER_HONEYPOT_FIELD}`} name={NEWSLETTER_HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
        </div>
        <label className="newsletter__label" htmlFor={`${id}-email`}>{COPY.label}</label>
        <div className="newsletter__row">
          <input
            id={`${id}-email`}
            className="newsletter__input"
            type="email"
            name="email"
            inputMode="email"
            autoComplete="email"
            placeholder={COPY.placeholder}
            required
          />
          <button className="newsletter__button" type="submit" disabled={busy}>
            {busy ? COPY.submitting : COPY.button}
          </button>
        </div>
      </fetcher.Form>
      {/* Always mounted so screen readers announce each new message. */}
      <p
        className={`newsletter__message${isError ? ' is-error' : ''}`}
        role={isError ? 'alert' : 'status'}
        aria-live="polite"
      >
        {text}
      </p>
      <p className="newsletter__consent">
        {COPY.consent}{' '}
        <Link to="/policies/privacy-policy">{COPY.privacyLabel}</Link>
      </p>
    </div>
  );
}
