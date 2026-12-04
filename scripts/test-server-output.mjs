/** Exercise emitted JS separately from Node's direct TypeScript test runner. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import ts from 'typescript';
const root=fileURLToPath(new URL('../',import.meta.url));
test('compiled API loads in Node and handles unconfigured services without TypeScript sources',async()=>{
 const output=await mkdtemp(join(tmpdir(),'salesbeyond-emitted-api-'));
 const priorEnabled=process.env.SEAT_HOLDS_ENABLED;process.env.SEAT_HOLDS_ENABLED='0';
 const priorCheckoutEnabled=process.env.CHECKOUT_ENABLED;process.env.CHECKOUT_ENABLED='0';
 try{
  const config=ts.readConfigFile(join(root,'tsconfig.json'),ts.sys.readFile);
  const {options}=ts.parseJsonConfigFileContent(config.config,ts.sys,root);
  await writeFile(join(output,'package.json'),JSON.stringify({type:'module'}));
  for(const source of [
   'api/seat-api.ts','src/server/holdRuntime.ts','src/server/holdApi.ts','src/server/holdStore.ts',
   'api/cart.ts','src/server/cartApi.ts','src/server/cartRuntime.ts',
   'api/checkout.ts','api/stripe-webhook.ts','src/server/checkoutRuntime.ts',
   'src/server/checkoutApi.ts','src/server/checkoutStore.ts','src/server/stripeCheckout.ts',
   'src/domain/checkout.ts','src/domain/orderContract.ts','src/domain/checkoutProviderContract.ts',
   'api/orders.ts','src/server/buyerOrdersRuntime.ts','src/server/buyerOrdersApi.ts','src/server/buyerOrdersStore.ts',
   'src/domain/buyerOrdersCursor.ts','src/data/event.ts','src/data/stadium.ts','src/data/eneaLayout.ts',
   'src/data/accessiblePlatforms.ts',
  ]){
   const emitted=ts.transpileModule(await readFile(join(root,source),'utf8'),{compilerOptions:options,fileName:source});
   const target=join(output,source.replace(/\.ts$/,'.js'));
   await mkdir(dirname(target),{recursive:true});await writeFile(target,emitted.outputText);
  }
  const {default:api}=await import(pathToFileURL(join(output,'api/seat-api.js')).href);
  const response=await api.fetch(new Request('https://salesbeyond.vercel.app/api/seat-api?op=status'));
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true,configured:false,mode:'demo'});
  const unavailable=await api.fetch(new Request('https://salesbeyond.vercel.app/api/seat-api?op=inventory&eventId=enea-demo'));
  assert.equal(unavailable.status,503);assert.equal((await unavailable.json()).error.code,'backend_not_configured');
  const current=await api.fetch(new Request('https://salesbeyond.vercel.app/api/seat-api?op=current&eventId=enea-demo'));
  assert.equal(current.status,503);assert.equal((await current.json()).error.code,'backend_not_configured');
  const {default:cart}=await import(pathToFileURL(join(output,'api/cart.js')).href);
  const cartStatus=await cart.fetch(new Request('https://salesbeyond.vercel.app/api/cart?op=status'));
  assert.equal(cartStatus.status,200);
  assert.deepEqual(await cartStatus.json(),{ok:true,configured:false,mode:'unavailable'});
  const {default:checkout}=await import(pathToFileURL(join(output,'api/checkout.js')).href);
  const checkoutStatus=await checkout.fetch(new Request('https://salesbeyond.vercel.app/api/checkout?op=status'));
  assert.equal(checkoutStatus.status,200);
  assert.deepEqual(await checkoutStatus.json(),{ok:true,configured:false,mode:'unavailable'});
  const {default:webhook}=await import(pathToFileURL(join(output,'api/stripe-webhook.js')).href);
  const disabledWebhook=await webhook.fetch(new Request('https://salesbeyond.vercel.app/api/stripe-webhook',{method:'POST',body:'{}'}));
  assert.equal(disabledWebhook.status,503);
  const {default:orders}=await import(pathToFileURL(join(output,'api/orders.js')).href);
  const listUrl='https://salesbeyond.vercel.app/api/orders?op=list&eventId=enea-demo';
  const emptyOrders=await orders.fetch(new Request(listUrl));
  assert.equal(emptyOrders.status,200);
  assert.deepEqual(await emptyOrders.json(),{ok:true,orders:[],nextCursor:null});
  const {createBuyerOrdersRuntime}=await import(pathToFileURL(join(output,'src/server/buyerOrdersRuntime.js')).href);
  const unavailableOrders=await createBuyerOrdersRuntime({})(new Request(listUrl,{
   headers:{Cookie:`__Host-salesbeyond_fan=${'a'.repeat(64)}`},
  }));
  assert.equal(unavailableOrders.status,503);
  assert.deepEqual(await unavailableOrders.json(),{ok:false,error:{code:'backend_not_configured'}});
 }finally{
  if(priorEnabled===undefined)delete process.env.SEAT_HOLDS_ENABLED;else process.env.SEAT_HOLDS_ENABLED=priorEnabled;
  if(priorCheckoutEnabled===undefined)delete process.env.CHECKOUT_ENABLED;else process.env.CHECKOUT_ENABLED=priorCheckoutEnabled;
  await rm(output,{recursive:true,force:true});
 }
});
