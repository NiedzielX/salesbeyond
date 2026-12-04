import {createHash} from 'node:crypto';

export type RuntimePatch=Readonly<{
 file:string;
 sha256:string;
 edits:readonly Readonly<{find:string;replace:string}>[];
}>;
export const presentationRuntimeVersion='0.109.1';
const digest=(text:string)=>createHash('sha256').update(text).digest('hex');
function replaceOnce(source:string,find:string,replace:string){
 const index=source.indexOf(find);
 if(!find||index<0||source.indexOf(find,index+find.length)>=0)throw new Error('Presentation patch anchor is missing or ambiguous');
 return source.slice(0,index)+replace+source.slice(index+find.length);
}
/** Only the exact pinned original, or this exact already-patched result, is accepted. */
export function patchPresentationSource(source:string,patch:RuntimePatch,version:string):string{
 if(version!==presentationRuntimeVersion)throw new Error('Unsupported presentation runtime version');
 if(digest(source)===patch.sha256)return patch.edits.reduce((text,edit)=>replaceOnce(text,edit.find,edit.replace),source);
 try{
  const original=[...patch.edits].reverse().reduce((text,edit)=>replaceOnce(text,edit.replace,edit.find),source);
  if(digest(original)===patch.sha256)return source;
 }catch{/* A changed or partially transformed module must fail closed. */}
 throw new Error(`Presentation runtime source mismatch: ${patch.file}`);
}
