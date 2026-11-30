import {createCheckoutRuntime} from '../src/server/checkoutRuntime.ts';

declare const process: {env: Readonly<Record<string, string | undefined>>};
export default {fetch: createCheckoutRuntime(process.env).checkout};
