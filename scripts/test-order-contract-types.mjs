/** Negative type checks are compiled explicitly: normal tsconfig excludes *.test.ts. */
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=resolve(process.argv[2]??fileURLToPath(new URL('../',import.meta.url)));
const temporary=await mkdtemp(join(tmpdir(),'salesbeyond-order-types-'));
try{
 const fixture=join(temporary,'contract.ts');
 const orderPath=JSON.stringify(join(root,'src/domain/orderContract.ts'));
 const providerPath=JSON.stringify(join(root,'src/domain/checkoutProviderContract.ts'));
 await writeFile(fixture,`
import {reduceOrder, type OrderState} from ${orderPath};
import type {NormalizedPaymentEvent, VerifiedPaymentEvent} from ${providerPath};
declare const plain: NormalizedPaymentEvent;
declare const trusted: VerifiedPaymentEvent;
declare const order: OrderState;
// @ts-expect-error A paid event must carry the authoritative comparison amount.
const missingAmount: NormalizedPaymentEvent = {providerId:'p', providerEventId:'e', orderId:'o', kind:'paid', currency:'PLN'};
// @ts-expect-error A paid event must carry its currency as well as its amount.
const missingCurrency: NormalizedPaymentEvent = {providerId:'p', providerEventId:'e', orderId:'o', kind:'paid', amountMinor:15099};
// @ts-expect-error Normalized fields alone do not carry adapter verification provenance.
const forged: VerifiedPaymentEvent = plain;
// @ts-expect-error An unverified notification cannot enter the payment reducer.
reduceOrder(order, {type:'payment', event:plain, processedEventKeys:new Set<string>()}, 0);
reduceOrder(order, {type:'payment', event:trusted, processedEventKeys:new Set<string>()}, 0);
// @ts-expect-error The authoritative price snapshot is readonly.
order.snapshot.items[0].priceMinor = 1;
// @ts-expect-error Snapshot item collections cannot be extended.
order.snapshot.items.push(order.snapshot.items[0]);
`);
 const program=ts.createProgram([fixture],{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,
  moduleResolution:ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions:true,noEmit:true,strict:true,skipLibCheck:true,
  types:[],lib:['lib.es2022.d.ts','lib.dom.d.ts','lib.dom.iterable.d.ts'],
 });
 const diagnostics=ts.getPreEmitDiagnostics(program);
 const errors=ts.formatDiagnosticsWithColorAndContext(diagnostics,{
  getCurrentDirectory:()=>root,getCanonicalFileName:p=>p,getNewLine:()=> '\n',
 });
 assert.equal(diagnostics.length,0,errors);
 console.log('Order contract type boundary and readonly snapshot: pass');
}finally{await rm(temporary,{recursive:true,force:true});}
