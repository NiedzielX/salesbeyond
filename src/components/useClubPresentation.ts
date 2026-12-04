import {useSyncExternalStore} from 'react';
import {resolveClubPresentation} from '../data/clubPresentation';

const snapshot=()=>resolveClubPresentation(new URLSearchParams(window.location.search).get('club'));
const serverSnapshot=()=>resolveClubPresentation(null);
const subscribe=(notify:()=>void)=>{
 window.addEventListener('popstate',notify);
 return ()=>window.removeEventListener('popstate',notify);
};

/** URL-only presentation changes never key/remount the fan experience. */
export function useClubPresentation(){return useSyncExternalStore(subscribe,snapshot,serverSnapshot);}
