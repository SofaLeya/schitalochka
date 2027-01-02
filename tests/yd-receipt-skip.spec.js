const { test, expect } = require('@playwright/test');

async function probe(page, scenario, arg) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('probe marker missing');
    await route.fulfill({
      response,
      body: html.replace(marker, 'window.__ydSafe = () => (' + scenario.toString() + ')(' + JSON.stringify(arg) + ');\n' + marker),
    });
  });
  await page.goto('/index.html');
  return page.evaluate(async () => await window.__ydSafe());
}

function base() {
  return {
    cur: 'RUB', demo: false, simple: true,
    accounts: [{ id: 'a1', type: 'main', start: 10000, name: 'Карта' }],
    entries: [], incomes: [], recur: [], rules: [], tomb: {},
    pet: { kind: 'fluff', visualStyle: 'glossy', name: 'Тест' },
  };
}

test('two offline devices record one planned receipt, third device and repeat see one income', async ({page})=>{
  const got=await probe(page,async function(seed){
    T='2027-01-15';const clone=x=>JSON.parse(JSON.stringify(x));
    const row={id:'salary1',name:'Оклад',day:10};
    function device(){
      S=clone(seed);S.incomes=[row];
      const added=payoutIncomeApply(row,'2027-01',{amt:50000,date:'2027-01-10',acc:'a1'});
      if(!added.ok||!payoutIncomeApply(row,'2027-01',{amt:50000}).existed)throw Error('receipt');
      return clone(S);
    }
    const a=device(),b=device();
    ydListDevPacks=async()=>[{path:'a'},{path:'b'}];
    ydDownloadPath=async k=>({data:clone(k==='a'?a:b)});
    const cloud=await ydCloudUnion({data:a}), again=await ydCloudUnion({data:cloud});
    S=again;
    return [balance(),incomeReceived(row,'2027-01').length,again.entries.length,ydLocalCoveredByCloud(a,again),ydLocalCoveredByCloud(b,again)];
  },base());
  expect(got).toEqual([60000,1,1,true,true]);
});

test('conflicting amounts, mixed versions and independent legacy IDs stop without changing either copy',async({page})=>{
  const got=await probe(page,async function(seed){
    const cl=x=>JSON.parse(JSON.stringify(x)), row={id:'salary1',name:'Оклад',day:10};
    const one=(v,id)=>{S=cl(seed);payoutIncomeApply(row,'2027-01',{amt:v,date:'2027-01-10',acc:'a1'});if(id)S.entries[0].id=id;return cl(S)};
    const a=one(50000),b=one(40000),oldA=one(50000,'legacy-a'),oldB=one(50000,'legacy-b');
    const changed=cl(a),changed2=cl(a);changed.entries[0].amt=51000;changed2.entries[0].amt=52000;
    let out=[];
    for(const [x,y] of [[a,b],[a,oldA],[oldA,oldB],[changed,changed2]]){
      const before=JSON.stringify([x,y]);ydListDevPacks=async()=>[{path:'shadow'}];ydDownloadPath=async()=>({data:y});
      try{await ydCloudUnion({data:x});out.push('unexpected')}catch(e){out.push([e.code,JSON.stringify([x,y])===before])}
    }
    return out;
  },base());
  expect(got).toEqual(Array(4).fill(['pay-conflict',true]));
});

test('manual deposits, distinct occurrences and known partials survive; stale skip undo and re-skip converge',async({page})=>{
  const got=await probe(page,async function(seed){
    T='2027-01-15';const cl=x=>JSON.parse(JSON.stringify(x)),s=cl(seed),e=(id,iid,period,amt)=>({id,type:'i',cat:'salary',iid,payYm:period,date:'2027-01-10',amt,acc:'a1'});
    s.entries=[e('a','i~01','2027-01',100),e('b','i~01','2027-01',200),e('c','i~02','2027-01',300),e('d','i~01','2027-02',400),e('x',null,null,100)];
    const peer=cl(s);peer.entries=peer.entries.filter(x=>x.id!=='a');peer.entries.push(e('y',null,null,100));
    const g=merge3State(null,s,peer);S=g;const money=balance();
    const key='r:bill:2027-01';S=cl(seed);S.markSkip=[key];const legacy=cl(S);
    setMarkSkip(key,false);const after=cl(S);
    const transport=async(main,packs)=>{ydListDevPacks=async()=>packs.map((_,i)=>({path:String(i)}));ydDownloadPath=async p=>({data:cl(packs[p])});return await ydCloudUnion({data:cl(main)})};
    const a=await transport(after,[legacy,after]),b=await transport(legacy,[a,legacy]),lost=ydLocalCoveredByCloud(after,legacy);
    S=a;const skipped=markSkipped('r','bill','2027-01');setMarkSkip(key,true);
    const again=await transport(after,[S,b,legacy]);S=again;
    return [g.entries.length,money,skipped,b.markSkip.length,lost,ydLocalCoveredByCloud(after,b),markSkipped('r','bill','2027-01'),again.markSkipRev[key]];
  },base());
  expect(got).toEqual([6,11200,false,0,false,true,true,2]);
});

test('already-inflated legacy cloud is not coverage; deliberate partial payments from two devices still union',async({page})=>{
  const got=await probe(page,function(seed){
    const cl=x=>JSON.parse(JSON.stringify(x));
    const a=cl(seed),b=cl(seed),e={id:'a',iid:'i',payYm:'2027-01',amt:50000,acc:'a1',type:'i',date:'2027-01-01'};
    a.entries.push(e);b.entries.push({...e,id:'b'});const bad={...a,entries:[...a.entries,...b.entries]};
    const covered=ydLocalCoveredByCloud(a,bad);let error='';
    try{merge3State(null,a,bad)}catch(e){error=e.code}
    a.entries[0].payPart=b.entries[0].payPart=true;
    return [covered,error,merge3State(null,a,b).entries.length];
  },base());expect(got).toEqual([false,'pay-conflict',2]);
});

test('actual sync refuses divergent receipts before PUT or adoption, retains pending state; delete beats stale shadow',async({page})=>{
  const got=await probe(page,async function(seed){
    const cl=x=>JSON.parse(JSON.stringify(x)),row={id:'i',day:1,name:'Оклад'}, mk=v=>{S=cl(seed);payoutIncomeApply(row,'2027-01',{amt:v,acc:'a1',date:'2027-01-01'});return cl(S)};
    const a=mk(50000),b=mk(49900);S=cl(a);const old=JSON.stringify(S);
    ydSet({tok:'test',prov:'yd',dev:'A',mod:'old',chg:101,sent:100,bk:T});
    ydBaseSet(seed);YD.busy=false;YD.phrBusy=false;YD.again=false;
    let writes=0;ydUpload=async()=>{writes++};ydMeta=async()=>({modified:'new'});
    ydDownload=async()=>({data:cl(b)});ydListDevPacks=async()=>[];await ydSync();
    const intact=JSON.stringify(S)===old;const id=a.entries[0].id,del=cl(a);del.tomb[id]=del.entries[0].upd+100;del.entries=[];
    const deleted=merge3State(null,del,a);
    S=cl(deleted);payoutIncomeApply(row,'2027-01',{amt:50000,acc:'a1',date:'2027-01-01'});
    const restored=merge3State(null,del,S);
    return [YD.st,YD.msg,writes,ydDirty(),intact,deleted.entries.length,restored.entries.length,restored.entries[0].id===id];
  },base());expect(got[0]).toBe('err');expect(got[1]).toContain('разные записи одной выплаты');
  expect(got.slice(2)).toEqual([0,true,true,0,1,true]);
});

test('explicit backup rollback outranks an older edit and undone mark; unrelated receipts remain untouched',async({page})=>{
  const got=await probe(page,async function(seed){
    const cl=x=>JSON.parse(JSON.stringify(x)),row={id:'i',day:1,name:'Оклад'},key='r:bill:2027-01';
    T='2027-01-15';S=cl(seed);payoutIncomeApply(row,'2027-01',{amt:50000,acc:'a1',date:'2027-01-01'});
    S.entries[0].upd=10;S.markSkip=[key];
    const backup=cl(S),prior=cl(S),id=backup.entries[0].id;
    prior.entries[0].amt=51000;prior.entries[0].upd=20;prior.markSkip=[];prior.markSkipRev={[key]:-2};
    const extra={id:'unrelated',type:'i',amt:100,date:T,acc:'a1',upd:30};
    prior.entries.push(extra);S=cl(backup);S.entries.push(cl(extra));
    ydRestoreIntent(prior,{unrelated:true});restoreTouchAll({unrelated:true},true);
    const restored=cl(S);
    const transport=async(main,packs)=>{ydListDevPacks=async()=>packs.map((_,i)=>({path:String(i)}));ydDownloadPath=async p=>({data:cl(packs[p])});return await ydCloudUnion({data:cl(main)})};
    const union=await transport(restored,[prior,backup]),again=await transport(prior,[union,restored]);S=again;
    const updated=cl(again);updated.entries.find(e=>e.id===id).amt=52000;updated.entries.find(e=>e.id===id).upd=restored.entries[0].upd+100;
    const newer=merge3State(again,again,updated);
    const conflict1=cl(updated),conflict2=cl(updated);conflict1.entries.find(e=>e.id===id).amt=53000;conflict2.entries.find(e=>e.id===id).amt=54000;
    let err='';try{merge3State(null,conflict1,conflict2)}catch(e){err=e.code}
    return [balance(),markSkipped('r','bill','2027-01'),again.entries.find(e=>e.id==='unrelated').upd,again.entries.find(e=>e.id===id).amt,ydLocalCoveredByCloud(restored,again),newer.entries.find(e=>e.id===id).amt,err];
  },base());expect(got).toEqual([60100,true,30,50000,true,52000,'pay-conflict']);
});

test('restore of old unskipped profile suppresses stale skip then allows new deliberate skip',async({page})=>{
 const got=await probe(page,seed=>{
   const cl=x=>JSON.parse(JSON.stringify(x)),key='r:bill:2027-01',prior=cl(seed);prior.markSkip=[key];prior.markSkipRev={[key]:5};
   S=cl(seed);ydRestoreIntent(prior,{});const restored=cl(S),union=merge3State(null,restored,prior);S=union;
   const before=markSkipped('r','bill','2027-01');setMarkSkip(key,true);const again=merge3State(null,S,prior);S=again;
   return [before,ydLocalCoveredByCloud(restored,union),markSkipped('r','bill','2027-01')];
 },base());expect(got).toEqual([false,true,true]);
});

test('reserved ID colliding with an unrelated imported transaction never drops that transaction',async({page})=>{
 const got=await probe(page,seed=>{
   T='2027-01-15';const cl=x=>JSON.parse(JSON.stringify(x)),row={id:'i',day:1,name:'Оклад'};
   S=cl(seed);payoutIncomeApply(row,'2027-01',{amt:50000,acc:'a1',date:'2027-01-01'});const paid=cl(S),id=paid.entries[0].id;
   const prior=cl(seed);prior.entries=[{id,hist:true,type:'e',amt:25,cat:'other',date:T,acc:'a1'}];
   S=cl(prior);const added=payoutIncomeApply(row,'2027-01',{amt:50000,acc:'a1',date:'2027-01-01'});
   let err='';try{merge3State(null,prior,paid)}catch(e){err=e.code}
   return [added.ok,S.entries.length,S.entries[0].amt,err];
 },base());expect(got).toEqual([false,1,25,'pay-conflict']);
});

test('temp limit cancellation outranks stale shadows; explicit reapply / expiry converge without losing unrelated entries',async({page})=>{
  const got=await probe(page,seed=>{
    const cl=x=>JSON.parse(JSON.stringify(x)), rows=[];
    T='2027-03-15';
    for(const v of [0,37,600])for(const days of [1,10,29]){
      S=cl(seed);const until=iso(new Date(2027,2,15+days));
      const temp={v,from:T,until,ordinary:1000};S.dayLimitTemp=cl(temp);const old=cl(S);
      setDayLimitTemp(null);const cancel=cl(S);
      const stale=cl(old);stale.entries.push({id:'B',type:'e',cat:'other',amt:37,acc:'a1',date:T});
      const synced=merge3State(null,stale,cancel);S=cl(synced);setDayLimitTemp({...temp,v:v+1});
      const applied=merge3State(null,cancel,merge3State(null,S,stale));
      S=cl(applied);T='2027-05-01';const expired=cashGapExpireTemp();const end=merge3State(null,applied,S);T='2027-03-15';
      rows.push([synced.dayLimitTemp||null,ydLocalCoveredByCloud(cancel,stale),applied.dayLimitTemp.v,applied.entries.length,expired,end.dayLimitTemp||null]);
    }
    return rows;
  },base());expect(got).toEqual([0,37,600].flatMap(v=>Array.from({length:3},()=>[null,false,v+1,1,true,null])));
});


test('legacy 216 writers may change projections, not the register or unrelated operations',async({page})=>{
  const got=await probe(page,async seed=>{
    const t={v:700,from:'2027-03-15',until:'2027-03-18',ordinary:1000}, cl=x=>JSON.parse(JSON.stringify(x));
    const legacy={...seed,dayLimitTemp:t};
    S=cl(legacy);setDayLimitTemp(t);const active=cl(S);
    const oldCancel=cl(active);delete oldCancel.dayLimitTemp; // literal #216 cancellation
    oldCancel.entries.push({id:'B',type:'e',cat:'other',amt:37,acc:'a1',date:'2027-03-15'});
    setDayLimitTemp(null);const cancel=cl(S);
    const oldSet=cl(cancel);oldSet.dayLimitTemp={...t,v:300};oldSet.entries=cl(oldCancel.entries); // #216 reapply
    ydListDevPacks=async()=>[];
    const a=await ydCloudUnion({data:oldCancel}),b=await ydCloudUnion({data:oldSet});
    ydListDevPacks=async()=>[{path:'b'}];ydDownloadPath=async()=>({data:oldSet});
    const union=await ydCloudUnion({data:active});
    const reloaded=migrate(cl(oldSet));S=cl(legacy);ydRestoreIntent(cancel,{});const restored=merge3State(null,S,oldSet);
    const big={...cancel,dayLimitTempOp:JSON.stringify(['9999999999999999',null])};S=big;setDayLimitTemp(t);
    const huge=tempRev(S),bad={...oldSet,dayLimitTempOp:JSON.stringify(['abc',null])};
    return [ydCloudProfileOk(legacy),ydCloudProfileOk(oldCancel),ydCloudProfileOk(oldSet),ydCloudProfileOk(bad),
      ydCloudProfileOk({...oldCancel,entries:[{...oldCancel.entries[0],amt:-37}]}),
      a.dayLimitTemp.v,a.entries.length,b.dayLimitTemp||null,b.entries.length,union.dayLimitTemp||null,union.entries.length,
      reloaded.dayLimitTemp||null,restored.dayLimitTemp.v,tempRev(restored),huge];
  },base());expect(got).toEqual([true,true,true,false,false,700,1,null,1,null,1,null,700,'3','10000000000000000']);
});
test('same-clock concurrent temp edits choose one intact value in both orders; same-clock cancellation wins',async({page})=>{
 const got=await probe(page,seed=>{
   const t={v:700,from:'2027-03-15',until:'2027-03-18',ordinary:1000};
   S={...seed};setDayLimitTemp(t);const a={...S};
   S={...seed};setDayLimitTemp({...t,v:300,until:'2027-03-20'});const b={...S};
   S={...seed};setDayLimitTemp(null);const cancel={...S};
   const ab=merge3State(null,a,b),ba=merge3State(null,b,a),dead=merge3State(null,cancel,ab);
   return [m3eq(ab.dayLimitTemp,ba.dayLimitTemp),m3eq(ab.dayLimitTemp,a.dayLimitTemp)||m3eq(ab.dayLimitTemp,b.dayLimitTemp),dead.dayLimitTemp||null];
 },base());expect(got).toEqual([true,true,null]);
});
