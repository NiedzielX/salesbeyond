import {createBuyerOrdersApi} from './buyerOrdersApi.ts';
import {createSupabaseBuyerOrdersStore} from './buyerOrdersStore.ts';

function readOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) {
      return url.origin;
    }
  } catch {
    // Invalid configuration leaves the buyer orders database unavailable.
  }
  return null;
}

export function createBuyerOrdersRuntime(env: Readonly<Record<string, string | undefined>>, fetcher?: typeof fetch) {
  const origin = readOrigin(env.APP_ORIGIN);
  const {SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey} = env;
  let store = null;
  if (origin && url && serviceKey) {
    try {
      store = createSupabaseBuyerOrdersStore({url, serviceKey, fetcher});
    } catch {
      // Reject invalid database configuration before any outbound request.
    }
  }
  return createBuyerOrdersApi({origin, store});
}
