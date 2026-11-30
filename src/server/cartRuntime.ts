import {createCartApi} from './cartApi.ts';
import {createHoldServices} from './holdRuntime.ts';

export function createCartRuntime(env: Readonly<Record<string, string | undefined>>, fetcher?: typeof fetch) {
  return createCartApi({
    ...createHoldServices(env, fetcher),
    log: (code, requestId) => console.error('Cart backend failure', {code, requestId}),
  });
}
