import {createCartRuntime} from '../src/server/cartRuntime.ts';

declare const process: {env: Readonly<Record<string, string | undefined>>};

export default {fetch: createCartRuntime(process.env)};
