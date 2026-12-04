import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fanSessionNotice,renderUiMessage,routeNotice,ruleNotice,uiMessage} from '../i18n/uiMessage.ts';
import {interpolate} from './locale.ts';
import pl from '../i18n/pl.ts';
import en from '../i18n/en.ts';

test('an existing notice changes language without replacing its data or repeating the action',()=>{
 const notice=uiMessage('notice.addedPair',{sector:'II-2'}),before=JSON.stringify(notice);
 const translate=(catalog:typeof en)=>(key:keyof typeof pl,params?:Readonly<Record<string,string|number>>)=>interpolate(catalog[key],params);
 assert.match(renderUiMessage(notice,translate(pl)),/Dodano zatokę/);
 assert.equal(renderUiMessage(notice,translate(en)),'Wheelchair bay and companion place added · section II-2.');
 assert.equal(JSON.stringify(notice),before);
 assert.equal(renderUiMessage(null,translate(en)),'');
});
test('rule and route notices use closed mappings and the actual event limit',()=>{
 const notice=ruleNotice('limit',6)!;
 assert.equal(interpolate(en[notice.key],notice.params),'The selection limit is 6 places. Remove some of your current selection.');
 for(const reason of ['closed','sold-out','invalid-limit','unavailable','unknown-seat','orphan-seat'] as const)assert.ok(ruleNotice(reason,6));
 assert.equal(ruleNotice(null,10),null);
 for(const code of ['constructor','__proto__','arbitrary backend text'])assert.equal(routeNotice(code),null);
 assert.equal(routeNotice('invalid-seat')?.key,'route.invalidSeat');
});
test('session notices preserve bootstrap priority and skipped counts across languages',()=>{
 const base={invalidLink:false,unavailable:false,invalid:false,discarded:0,restored:false,basketCount:0};
 assert.equal(fanSessionNotice(base),null);
 assert.equal(fanSessionNotice({...base,invalidLink:true,unavailable:true,invalid:true})?.key,'session.invalidLink');
 assert.equal(fanSessionNotice({...base,unavailable:true,invalid:true})?.key,'session.storageUnavailable');
 assert.equal(fanSessionNotice({...base,invalid:true,discarded:2})?.key,'session.invalid');
 const discarded=fanSessionNotice({...base,discarded:2,restored:true,basketCount:1})!;
 assert.equal(discarded.key,'session.discarded');assert.deepEqual(discarded.params,{count:2});
 assert.match(interpolate(en[discarded.key],discarded.params),/Skipped 2/);
 assert.equal(fanSessionNotice({...base,restored:true,basketCount:1})?.key,'session.restored');
});
