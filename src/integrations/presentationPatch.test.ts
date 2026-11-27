import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {transform} from 'esbuild';
import {patchPresentationSource,presentationRuntimeVersion} from '../../build/pinnedPresentationPatch.ts';
import {mapPresentationPatch} from '../../build/mapPresentationPatch.ts';
import {legacyPresentationPatches} from '../../build/legacyPresentationPatch.ts';
import {presentationPort} from './nativePresentation.ts';
test('installed pinned modules accept presentation extensions without altering dependency files',async()=>{
 const sdk=dirname(dirname(createRequire(import.meta.url).resolve('@seatlayer/core')));
 for(const patch of [mapPresentationPatch,...legacyPresentationPatches]){
  const file=join(sdk,patch.file),source=readFileSync(file,'utf8');
  const patched=patchPresentationSource(source,patch,presentationRuntimeVersion);
  assert.notEqual(patched,source);
  assert.equal(patchPresentationSource(patched,patch,presentationRuntimeVersion),patched);
  await transform(patched,{loader:'js',format:'esm'});
  assert.equal(readFileSync(file,'utf8'),source);
 }
});

test('runtime patch is version/hash pinned, exact, idempotent and rejects drift',()=>{
 const source='before;anchor;after',patch={file:'fixture.js',sha256:createHash('sha256').update(source).digest('hex'),edits:[{find:'anchor',replace:'publicApi();anchor'}]};
 const once=patchPresentationSource(source,patch,presentationRuntimeVersion);
 assert.equal(once,'before;publicApi();anchor;after');
 assert.equal(patchPresentationSource(once,patch,presentationRuntimeVersion),once);
 assert.throws(()=>patchPresentationSource(source,patch,'next'),/version/);
 assert.throws(()=>patchPresentationSource(source+'changed',patch,presentationRuntimeVersion),/source mismatch/);
 const ambiguous={...patch,sha256:createHash('sha256').update('anchor;anchor').digest('hex')};
 assert.throws(()=>patchPresentationSource('anchor;anchor',ambiguous,presentationRuntimeVersion),/ambiguous/);
});
test('presentation port requires a public method and forwards only explicit presentation data',()=>{
 const calls:unknown[]=[],engine={setPresentation(value:unknown){calls.push(value);}};
 const api=presentationPort<{lookAroundHint:string}>(engine),value={lookAroundHint:'Look around'};
 api.setPresentation(value);assert.deepEqual(calls,[value]);
 for(const missing of [null,{},undefined,{setPresentation:true}])assert.throws(()=>presentationPort(missing),/unavailable/);
});
