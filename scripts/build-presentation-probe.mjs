/** Build an isolated, instrumented App; never alter production sources. */
import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)).replace(/\/$/,'');
const out=process.env.QA_SITE??'/tmp/b5b-ac7-site';
const plugin={name:'presentation-counters',setup(b){
 b.onResolve({filter:/\.\/integrations\/eneaModel$/},()=>({path:root+'/src/integrations/eneaModel.ts',namespace:'probe-geometry'}));
 b.onResolve({filter:/\.\/data\/event$/},()=>({path:root+'/src/data/event.ts',namespace:'probe-catalog'}));
 b.onResolve({filter:/\.css$/},()=>({path:'styles',namespace:'probe-css'}));
 b.onLoad({filter:/.*/,namespace:'probe-css'},()=>({loader:'js',contents:''}));
 for(const [namespace,file,fn,counter,ref] of [
  ['probe-geometry','integrations/eneaModel','createEneaModel','geometryCalls','geometry'],
  ['probe-catalog','data/event','seatsForEvent','catalogCalls','catalog'],
 ]){
  b.onLoad({filter:/.*/,namespace},()=>({loader:'js',resolveDir:root,contents:`
   import {${fn} as original} from ${JSON.stringify(root+'/src/'+file+'.ts')};
   export * from ${JSON.stringify(root+'/src/'+file+'.ts')};
   window.__presentationProbe ??= {geometryCalls:0,catalogCalls:0};
   export function ${fn}(...args){const p=window.__presentationProbe;p.${counter}++;const value=original(...args);p.${ref}=value;return value;}
  `}));
 }
}};
await mkdir(out,{recursive:true});
await build({entryPoints:[root+'/src/main.tsx'],bundle:true,format:'esm',platform:'browser',target:'es2022',outdir:out,entryNames:'app',plugins:[plugin],jsx:'automatic',conditions:['style'],logLevel:'warning'});
await writeFile(out+'/index.html',`<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="http://127.0.0.1:4177/src/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>`);
console.log(JSON.stringify({site:out}));
