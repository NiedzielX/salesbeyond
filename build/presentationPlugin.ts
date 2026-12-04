import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import type {Plugin as VitePlugin} from 'vite';
import type {Plugin as EsbuildPlugin} from 'esbuild';
import {mapPresentationPatch} from './mapPresentationPatch.ts';
import {patchPresentationSource,presentationRuntimeVersion,type RuntimePatch} from './pinnedPresentationPatch.ts';

/** SDK source stays untouched; both bundlers receive the same verified extension. */
export function presentationPlugins(extraPatches:readonly RuntimePatch[]=[]):{vite:VitePlugin;esbuild:EsbuildPlugin}{
 const require=createRequire(import.meta.url);
 const sdkRoot=dirname(dirname(require.resolve('@seatlayer/core')));
 const version=JSON.parse(readFileSync(join(sdkRoot,'package.json'),'utf8')).version as string;
 if(version!==presentationRuntimeVersion)throw new Error('Unsupported presentation runtime version');
 const patches=[mapPresentationPatch,...extraPatches];
 const pluginName='pinned-presentation-api-'+createHash('sha256').update(JSON.stringify(patches)).digest('hex').slice(0,12);
 const byPath=new Map(patches.map(patch=>[join(sdkRoot,patch.file).replaceAll('\\','/'),patch]));
 const forFile=(id:string)=>byPath.get(id.split('?')[0].replaceAll('\\','/'));
 return {
  vite:{name:pluginName,enforce:'pre',transform(code,id){
   const patch=forFile(id);return patch?{code:patchPresentationSource(code,patch,version),map:null}:null;
  }},
  esbuild:{name:pluginName,setup(build){
   build.onLoad({filter:/[\\/]@seatlayer[\\/]core[\\/]dist[\\/].*\.js$/},args=>{
    const patch=forFile(args.path);if(!patch)return;
    return {contents:patchPresentationSource(readFileSync(args.path,'utf8'),patch,version),loader:'js',resolveDir:dirname(args.path)};
   });
  }},
 };
}
