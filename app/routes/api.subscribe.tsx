import {data, redirect} from 'react-router';
import type {Route} from './+types/api.subscribe';
import {
  isValidEmail,
  NEWSLETTER_HONEYPOT_FIELD,
  NEWSLETTER_WELCOME_SESSION_KEY,
  normalizeEmail,
  welcomeCodeFor,
} from '~/lib/newsletter';
import {InvalidEmailError, subscribeEmail} from '~/lib/newsletter.server';
import {toLocalPath} from '~/lib/redirect';

/** POST only; GET is not a page. */
export async function loader() {
  throw new Response('Method Not Allowed', {status: 405});
}

// Best-effort per-IP throttle; Oxygen isolates are short-lived, so this
// only blunts bursts from one client.
const WINDOW_MS = 5_000;
const lastSubmit = new Map<string, number>();

function clientIp(request: Request) {
  return (
    request.headers.get('oxygen-buyer-ip') ??
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

function throttled(ip: string, now = Date.now()) {
  for (const [key, at] of lastSubmit) if (now - at > WINDOW_MS) lastSubmit.delete(key);
  const last = lastSubmit.get(ip);
  lastSubmit.set(ip, now);
  return last !== undefined && now - last < WINDOW_MS;
}

/** No answer at all (a lift, a captive portal): a message, not the error page. */
export async function clientAction({serverAction}: Route.ClientActionArgs) {
  try {
    return await serverAction();
  } catch (error) {
    // Redirects travel as thrown responses.
    if (error instanceof Response) throw error;
    return data({ok: false, error: 'failed'}, {status: 503});
  }
}

export async function action({request, context}: Route.ActionArgs) {
  if (request.method !== 'POST') {
    return data({ok: false, error: 'method'}, {status: 405});
  }
  const form = await request.formData();
  const wantsHtml = !request.headers.get('accept')?.includes('application/json')
    && form.get('_fetcher') !== '1';
  // The answer is added to the query string, so no fragment may follow it.
  const redirectTo = (toLocalPath(form.get('redirectTo')) ?? '/').split('#')[0];
  const answer = (
    body: {ok: boolean; status?: string; error?: string; welcomeCode?: string | null},
    status = 200,
  ) =>
    wantsHtml
      ? redirect(
          `${redirectTo}${redirectTo.includes('?') ? '&' : '?'}subscribed=${body.ok ? 1 : 0}${
            body.error ? `&reason=${body.error}` : ''
          }${body.status ? `&status=${body.status}` : ''}`,
        )
      : data(body, {status});

  const honeypot = form.get(NEWSLETTER_HONEYPOT_FIELD);
  if (typeof honeypot === 'string' && honeypot.trim() !== '') {
    return answer({ok: true, status: 'subscribed'});
  }
  const raw = form.get('email');
  const email = typeof raw === 'string' ? normalizeEmail(raw) : '';
  if (!isValidEmail(email)) return answer({ok: false, error: 'invalid'}, 400);
  if (throttled(clientIp(request))) return answer({ok: false, error: 'slow-down'}, 429);

  try {
    const result = await subscribeEmail(context.env, {email});
    if (result.status === 'disabled') return answer({ok: false, error: 'disabled'}, 503);
    // The code goes only to this subscriber: in the JSON reply, or (no-JS
    // redirect) through the session, never in the redirect URL.
    const welcomeCode = welcomeCodeFor(result.status, context.env.NEWSLETTER_WELCOME_CODE);
    if (wantsHtml) {
      if (welcomeCode) context.session.set(NEWSLETTER_WELCOME_SESSION_KEY, welcomeCode);
      return answer({ok: true, status: result.status});
    }
    return answer({ok: true, status: result.status, welcomeCode});
  } catch (error) {
    // "anna@gmail.con": trying again would never help, checking it does.
    if (error instanceof InvalidEmailError) {
      return answer({ok: false, error: 'invalid'}, 400);
    }
    const detail = error instanceof Error ? error.message : String(error);
    if (/ACCESS_DENIED|not approved to access/i.test(detail)) {
      console.error(
        'Admin token lacks customer scopes: add read_customers and write_customers to the app (the Dev Dashboard app behind SHOPIFY_CLIENT_ID/SHOPIFY_CLIENT_SECRET, or the app behind SHOPIFY_ADMIN_ACCESS_TOKEN), then approve the update in Shopify Admin.',
      );
    }
    console.error('Newsletter sign-up failed.', error);
    return answer({ok: false, error: 'failed'}, 502);
  }
}
