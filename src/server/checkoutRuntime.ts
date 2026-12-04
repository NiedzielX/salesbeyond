import {createCheckoutApi, createStripeWebhook} from './checkoutApi.ts';
import {createSupabaseCheckoutStore} from './checkoutStore.ts';
import {holdRateKey, sessionHash} from './holdApi.ts';
import {createStripeCheckout} from './stripeCheckout.ts';

type BackendEnv = Readonly<Record<string, string | undefined>>;

function readOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) {
      return url.origin;
    }
  } catch {
    // Invalid configuration leaves checkout disabled.
  }
  return null;
}

export function createCheckoutRuntime(env: BackendEnv, fetcher?: typeof fetch, now = Date.now) {
  const origin = readOrigin(env.APP_ORIGIN);
  const {STRIPE_SECRET_KEY: stripeKey, STRIPE_WEBHOOK_SECRET: signingSecret, HOLD_RATE_LIMIT_SECRET: rateSecret,
    SUPABASE_URL: databaseUrl, SUPABASE_SERVICE_ROLE_KEY: serviceKey} = env;
  let services = null;
  if (env.CHECKOUT_ENABLED === '1' && origin && stripeKey && signingSecret && /^whsec_[A-Za-z0-9]+$/.test(signingSecret)
    && rateSecret && rateSecret.length >= 32 && databaseUrl && serviceKey) {
    try {
      const store = createSupabaseCheckoutStore({url: databaseUrl, serviceKey, fetcher});
      const stripe = createStripeCheckout({secretKey: stripeKey, origin, fetcher});
      services = {store, stripe, now};
    } catch {
      // Bad credentials or invalid hosts cannot enable checkout status or outbound calls.
    }
  }
  const checkout = createCheckoutApi({services, origin, rateKey: async request => {
    // Vercel supplies this header at its edge, as for the seat hold limiter.
    const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (!address || !rateSecret) throw new Error('Trusted client address unavailable');
    return sessionHash(`sb_checkout:${await holdRateKey(address, rateSecret)}`);
  }});
  return {checkout, webhook: createStripeWebhook(services, signingSecret)};
}
