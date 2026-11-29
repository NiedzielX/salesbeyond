import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_IMAGE_BYTES} from './seatComparison.ts';
import {captureSeatPreview,prepareComparisonImage} from '../components/seatPreview.ts';

test('kadr odczytywany jest po renderze tej samej kamery, błędy nie udają obrazu',()=>{
 const calls:string[]=[];
 const image='data:image/jpeg;base64,example';
 assert.equal(captureSeatPreview(()=>{calls.push('render')},{toDataURL:(type,quality)=>{calls.push('capture');assert.equal(type,'image/jpeg');assert.equal(quality,.82);return image;}}),image);
 assert.deepEqual(calls,['render','capture']);
 assert.equal(captureSeatPreview(()=>{throw new Error('context lost')},{toDataURL:()=>{throw new Error('must not capture')}}),null);
 assert.equal(captureSeatPreview(()=>{},{toDataURL:()=>{throw new Error('security error')}}),null);
 assert.equal(captureSeatPreview(()=>{},{toDataURL:()=> 'data:,'}),null);
});

test('comparison reuses a bounded source or performs one resize and rejects an oversized result', async () => {
 const originalImage = globalThis.Image;
 const originalDocument = globalThis.document;
 const source = 'data:image/jpeg;base64,AA==';
 const thumb = 'data:image/jpeg;base64,AQ==';
 let dimensions = {width:320,height:320};
 let output = thumb;
 const resized: {width:number;height:number}[] = [];
 let encodes = 0;
 class FakeImage {
  src = '';
  naturalWidth = dimensions.width;
  naturalHeight = dimensions.height;
  async decode() { assert.equal(this.src, source); }
 }
 globalThis.Image = FakeImage as unknown as typeof Image;
 globalThis.document = {
  createElement: (tag:string) => {
   assert.equal(tag,'canvas');
   const canvas = {
    width:0,height:0,
    getContext: (type:string) => {
     assert.equal(type,'2d');
     return {drawImage: () => resized.push({width:canvas.width,height:canvas.height})};
    },
    toDataURL: () => {encodes++; return output;},
   };
   return canvas;
  },
 } as unknown as Document;
 try {
  const request = new AbortController();
  assert.equal(await prepareComparisonImage(source,request.signal),source);
  assert.equal(encodes,0);
  dimensions = {width:1920,height:1080};
  assert.equal(await prepareComparisonImage(source,request.signal),thumb);
  assert.deepEqual(resized,[{width:640,height:360}]);
  output = `data:image/jpeg;base64,${Buffer.alloc(MAX_IMAGE_BYTES+1).toString('base64')}`;
  assert.equal(await prepareComparisonImage(source,request.signal),null);
  assert.equal(encodes,2,'an oversized encoding is discarded without retries');
  const cancelled = prepareComparisonImage(source,request.signal);
  request.abort();
  assert.equal(await cancelled,null);
  assert.equal(encodes,2,'cancelled work never resizes after decode');
 } finally {
  globalThis.Image = originalImage;
  globalThis.document = originalDocument;
 }
});
