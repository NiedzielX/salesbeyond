import {createBuyerOrdersRuntime} from '../src/server/buyerOrdersRuntime.ts';

declare const process: {env: Readonly<Record<string, string | undefined>>};
export default {fetch: createBuyerOrdersRuntime(process.env)};
