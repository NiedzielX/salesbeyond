import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {patchPresentationSource,presentationRuntimeVersion} from '../../build/pinnedPresentationPatch.ts';
import {presentationPort} from './nativePresentation.ts';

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
