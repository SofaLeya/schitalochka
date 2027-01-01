const {test,expect}=require('@playwright/test');
async function probe(page,fn){
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async r=>{const res=await r.fetch(),h=await res.text(),m='})();\n/* Новая версия на сайте:';if(!h.includes(m))throw Error('missing marker');await r.fulfill({response:res,body:h.replace(m,'window.run212=async()=>('+fn.toString()+')();\n'+m)})});await page.goto('/index.html'); return page.evaluate(()=>run212());
}
test('lost chg write: saved temporary limit is dirty and unsaved change cannot be acknowledged',async({page})=>{
 const o=await probe(page,()=>{S=migrate({v:1,simple:true,setup:1,onb:1,demo:false,accounts:[{id:'a1',type:'main',start:100}],entries:[]});saveLocal();ydSet({tok:'test',sent:10,chg:10});ydBaseSet(JSON.parse(lastRaw));S.dayLimitTemp={amount:50,until:'2027-01-03'};const durable=ydDurableProfileSaved();saveLocal();const orig=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k===YD.key)throw Error('quota');orig.call(this,k,v)};ydChanged();clearTimeout(YD.t);Storage.prototype.setItem=orig;return {durable,dirty:ydDirty()}});expect(o).toEqual({durable:false,dirty:true});
});
test('rendering 25 connected badges never rescans unchanged 1200-entry base',async({page})=>{
 const counts=await probe(page,()=>{S=migrate({v:1,cur:'RUB',simple:true,setup:1,onb:1,demo:false,accounts:[{id:'a1',type:'main',start:100}],entries:Array.from({length:1200},(_,i)=>({id:'s'+i,type:'e',amt:1,date:'2026-12-01',cat:'cafe',acc:'a1',upd:1}))});saveLocal();ydSet({tok:'test',sent:10,chg:10,at:1});ydBaseSet(JSON.parse(lastRaw));YD.st='ok';syncBtnInfo();let parses=0;const orig=JSON.parse;JSON.parse=function(s,...a){if(typeof s==='string'&&s.length>40000)parses++;return orig.call(this,s,...a)};try{for(let i=0;i<25;i++)syncBtnInfo()}finally{JSON.parse=orig}return parses});expect(counts).toBe(0);
});
test('small edit: confirmation journal does not copy entire base or its account token',async({page})=>{
 const o=await probe(page,async()=>{const a={v:1,entries:Array.from({length:1200},(_,i)=>({id:'s'+i,amt:i}))};ydSet({tok:'sensitive-fixture'});ydBaseSet(a);a.entries[100].amt++;let journal='';const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='yd-commit')journal=v;return orig.call(this,k,v)};try{if(!await ydConfirmCommit(a,{mod:'changed'}))throw Error('failed')}finally{Storage.prototype.setItem=orig}return {len:journal.length,token:journal.includes('sensitive-fixture'),amt:ydBase().entries[100].amt}});expect(o.amt).toBe(101);expect(o.len).toBeLessThan(512);expect(o.token).toBe(false);
});
test('interrupted base write: second tab reads last confirmed pair; reload repairs without reverting its newer metadata',async({page,context})=>{
  const interrupted=await probe(page,async()=>{
    ydSet({mod:'old',chg:1});ydBaseSet({v:1,entries:[{id:'one'}]});
    const orig=Storage.prototype.setItem;let candidate=false;
    Storage.prototype.setItem=function(k,v){
      if(k==='yd-base'){if(candidate)throw Error('recovery blocked');candidate=true}
      if(candidate&&k===YD.key)throw Error('metadata blocked');
      return orig.call(this,k,v)
    };
    try{return {ok:await ydConfirmCommit({v:1,entries:[{id:'two'}]},{mod:'new'}),journal:!!localStorage.getItem(YDJRN)}}finally{Storage.prototype.setItem=orig}
  });expect(interrupted).toEqual({ok:false,journal:true});
  const peer=await context.newPage();const view=await probe(peer,()=>{
    const old={mod:ydGet().mod,id:ydBase().entries[0].id,journal:!!localStorage.getItem(YDJRN)};
    ydSet({chg:123});return old;
  });expect(view).toEqual({mod:'old',id:'one',journal:true});
  const recovered=await probe(page,async()=>({ok:await ydCommitLock(ydRecoverCommit),chg:ydGet().chg,mod:ydGet().mod,id:ydBase().entries[0].id,journal:!!localStorage.getItem(YDJRN)}));
  expect(recovered).toEqual({ok:true,chg:123,mod:'old',id:'one',journal:false});
});
test('post-commit cleanup failure/reload preserves acknowledged base and a newer user write',async({page})=>{
  await probe(page,async()=>{ydSet({mod:'a'});ydBaseSet({entries:[{id:'1'}]});const rm=Storage.prototype.removeItem;
    Storage.prototype.removeItem=function(k){if(k===YDJRN)throw Error('cleanup');return rm.call(this,k)};
    try{await ydConfirmCommit({entries:[{id:'2'}]},{mod:'b'})}finally{Storage.prototype.removeItem=rm}
    ydSet({chg:999})
  });
  const result=await probe(page,async()=>({ok:await ydCommitLock(ydRecoverCommit),mod:ydGet().mod,chg:ydGet().chg,ids:ydBase().entries.map(e=>e.id)}));
  expect(result).toEqual({ok:true,mod:'b',chg:999,ids:['2']});
});
test('after all dirty-marker writes fail, reload sends only the saved settings change and a second sync makes no PUT',async({page})=>{
  const initial=await probe(page,()=>{
    S=migrate({v:1,cur:'RUB',simple:true,setup:1,onb:1,demo:false,accounts:[{id:'a1',type:'main',start:100}],entries:[]});
    S.ui={detail:'compact'};saveLocal();ydBaseSet(JSON.parse(lastRaw));ydSet({dev:'d',mod:'rev1',sent:10,chg:10,bk:iso(new Date())});
    S.ui.detail='large';saveLocal();ydSet({tok:'test'});
    const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('readonly')};
    try{ydChanged();clearTimeout(YD.t)}finally{Storage.prototype.setItem=orig}
    return {chg:ydGet().chg,pending:localStorage.getItem('yd-change-pending'),setting:JSON.parse(localStorage.getItem(KEY)).ui.detail}
  });
  expect(initial).toEqual({chg:10,pending:null,setting:'large'});
  const result=await probe(page,async()=>{
    let mod='rev1',main=ydBase(),writes=0;ydMeta=async()=>({modified:mod});ydDownload=async()=>({data:main,v:1});
    ydListDevPacks=async()=>[];ydDir=async()=>{};ydDaily=async()=>{};
    ydUpload=async(path,body)=>{if(path===YD.file){main=JSON.parse(body).data;mod='p'+(++writes)}};
    await ydSync();clearTimeout(YD.t);const once=writes;await ydSync();clearTimeout(YD.t);
    return {once,writes,setting:main.ui.detail,st:YD.st,local:JSON.parse(localStorage.getItem(KEY)).ui.detail}
  });
  expect(result).toEqual({once:1,writes:1,setting:'large',st:'ok',local:'large'});
});
test('unreadable checkpoint metadata does not roll back an already committed base',async({page})=>{
  const result=await probe(page,async()=>{
    ydSet({mod:'old'});ydBaseSet({entries:[{id:'one'}]});
    const rm=Storage.prototype.removeItem;
    Storage.prototype.removeItem=function(key){if(key===YDJRN)throw Error('cleanup');return rm.call(this,key)};
    try{await ydConfirmCommit({entries:[{id:'two'}]},{mod:'new'})}finally{Storage.prototype.removeItem=rm}
    const raw=ydBaseRaw(),get=Storage.prototype.getItem;
    Storage.prototype.getItem=function(key){if(key===YD.key)throw Error('unreadable');return get.call(this,key)};
    let recovery,read;
    try{recovery=await ydCommitLock(ydRecoverCommit);read=ydBase()}finally{Storage.prototype.getItem=get}
    return {recovery,unknown:read===undefined,kept:raw===ydBaseRaw(),mod:ydGet().mod,id:ydBase().entries[0].id};
  });
  expect(result).toEqual({recovery:false,unknown:true,kept:true,mod:'new',id:'two'});
});
test('a different durable KEY while confirmation is queued cancels stale acknowledgment',async({page})=>{
  const result=await probe(page,async()=>{
    ydSet({mod:'old'});ydBaseSet({entries:[]});const next={v:1,entries:[],author:'other-tab-fixture'};
    let release,ready;
    const started=new Promise(resolve=>{ready=resolve});
    const lock=navigator.locks.request('sch-yd-confirm',()=>new Promise(resolve=>{release=resolve;ready()}));
    await started;
    const queued=ydConfirmCommit({entries:[{id:'stale'}]},{mod:'new'});
    localStorage.setItem(KEY,JSON.stringify(next));release();await lock;
    return {ok:await queued,mod:ydGet().mod,base:ydBase().entries,author:JSON.parse(localStorage.getItem(KEY)).author};
  });
  expect(result).toEqual({ok:false,mod:'old',base:[],author:'other-tab-fixture'});
});
test('legacy tab can read confirmed base using plain JSON.parse, without a new profile field',async({page})=>{
  const result=await probe(page,async()=>{
    const old={v:1,accounts:[{id:'a',start:100}],entries:[{id:'x',amt:20}]};
    const next={...old,entries:[{id:'x',amt:21}]};
    await ydConfirmCommit(next,{mod:'r2'});
    return {legacy:JSON.parse(localStorage.getItem('yd-base')),current:ydBase(),mod:ydGet().mod};
  });
  const expected={v:1,accounts:[{id:'a',start:100}],entries:[{id:'x',amt:21}]};
  expect(result).toEqual({legacy:expected,current:expected,mod:'r2'});
});
