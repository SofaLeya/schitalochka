const {test,expect}=require('@playwright/test');
const clone=x=>JSON.parse(JSON.stringify(x));
const day='2027-01-02';
const fixture={v:1,cur:'RUB',simple:true,onb:1,setup:1,demo:false,entries:[],accounts:[
 {id:'a1',type:'main',start:1000,name:'Основная карта'},{id:'bank',type:'other',live:true,start:0,name:'Вторая карта'}
],recur:[],incomes:[],rules:[]};
// Three independent devices. Only the Disk transport is replaced, with shared main and per-device shadows.
async function device(browser,url,disk,id,offset=0) {
 const ctx=await browser.newContext({baseURL:url,serviceWorkers:'block'}),p=await ctx.newPage();
 await p.clock.setFixedTime(new Date(Date.parse(day+'T12:00:00Z')+offset));
 await p.exposeFunction('mockDisk',(op,path,body)=>{
  if(disk.offline)throw Error('offline synthetic Disk');if(op==='meta')return {modified:String(disk.rev)};
  if(op==='files')return Object.keys(disk.shadows).map(path=>({path}));
  if(op==='get')return {data:clone(path==='main'?disk.main:disk.shadows[path])};
  if(op==='put'){const data=JSON.parse(body).data;if(path==='main'){disk.main=data;disk.rev++;if(disk.race){disk.main=clone(disk.race);delete disk.race;disk.rev++}}else if(/dev-[^/]+\.json$/.test(path))disk.shadows[path]=data;}
 });
 await p.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 await p.route(/\/index\.html(?:\?.*)?$/,async r=>{
  const res=await r.fetch(),h=await res.text(),marker='})();\n/* Новая версия на сайте:';
  if(!h.includes(marker))throw Error('missing marker');
  const js=`ydMeta=()=>mockDisk('meta');ydDownload=()=>mockDisk('get','main');ydDownloadPath=p=>mockDisk('get',p);
   ydListDevPacks=()=>mockDisk('files');ydDir=ydDaily=async()=>{};ydListDailies=async()=>[];
   ydUpload=(p,b)=>mockDisk('put',p===YD.file?'main':p,b);
   let actualPulls=0;const realSync=ydSync;ydSync=()=>{if(!YD.busy&&!YD.phrBusy&&ydOn())actualPulls++;return realSync()};
   window.auditDevice={pulls:()=>actualPulls,queued:()=>!!YD.again,terminal:mode=>{if(mode==='corrupt')loadCorrupt=true;else if(mode==='expired')ydSet({prov:'gd',exp:0});else localStorage.removeItem(YD.key)},holdSync:async()=>{
      clearTimeout(YD.phrT);clearTimeout(YD.t);let begin,release;
      const started=new Promise(r=>begin=r),gate=new Promise(r=>release=r),original=ydMeta;
      ydMeta=async()=>{ydMeta=original;begin();await gate;return original()};
      window.releaseSync=()=>release();window.heldSync=ydSync();await started;
    },holdRestore:async(fail)=>{
     clearTimeout(YD.phrT);ydSet({phrCloudRev:0});let start,release;
     const begin=new Promise(r=>start=r),gate=new Promise(r=>release=r),original=ydDownload;
     ydDownload=async()=>{start();await gate;if(fail)throw Error('synthetic restore failure');return original()};const restoration=planHistRestore();await begin;
     ydDownload=original;window.resumeRestore=async()=>{release();await restoration};
    },seed:(s)=>{S=migrate(s);syncIdxReset();saveLocal();render()},meta:()=>({meta:ydGet(),base:ydBase(),dirty:ydDirty()}),
    failMeta:()=>{ydSet({sent:10,chg:13});const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===YD.key&&JSON.parse(v).mod==='2')throw Error('quota');return old.call(this,k,v)};window.undoFail=()=>Storage.prototype.setItem=old},
    setUnrelated:()=>{S.accounts[0].name='Переименованная карта';save()},connect:(base,id,mod='1')=>{if(base)ydBaseSet(base);ydSet({tok:'test',dev:id,mod,sent:0,chg:0,bk:T})},
    sync:async()=>{clearTimeout(YD.t);await ydRequestSync();return {st:YD.st,msg:YD.msg}},
    get:()=>({raw:JSON.parse(lastRaw),free:balance(),st:YD.st,notice:ydPanel(),net:accById('bank')?accBalN(accById('bank')):0}),
    merge:(b,l,r)=>merge3State(b,l,r)};\n`;
  await r.fulfill({response:res,body:h.replace(marker,js+marker)});
 });
 await p.goto('/index.html');
 await p.evaluate(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),fixture);
 await p.reload();
 return {p,ctx};
}
for(const [first,offset] of [['archive',0],['transfer',0],['archive',-5000],['archive',5000],['transfer',-5000],['transfer',5000]])test('archive vs transfer, '+first+' syncs first; clock offset '+offset,async({browser,baseURL})=>{
 const disk={};const a=await device(browser,baseURL,disk,'A',offset),b=await device(browser,baseURL,disk,'B');
 const base=(await a.p.evaluate(()=>auditDevice.get())).raw;
 Object.assign(disk,{rev:1,main:clone(base),shadows:{}});
 await a.p.locator('[data-a=walletCards]').click();
 await a.p.locator('.hero .hcard',{hasText:'Вторая карта'}).click();
 await a.p.locator('#ov [data-a=editAcc]').click();
 await a.p.locator('#ov [data-a=askDel]').click();
 await a.p.locator('#ov [data-a=delAcc]').click();
 await a.p.waitForSelector('#ov',{state:'hidden'});
 await b.p.locator('.tabs .plus').click();
 await b.p.locator('[data-a=stype][data-v=t]').click();
 await b.p.selectOption('#f_from','a1');await b.p.selectOption('#f_to','bank');
 await b.p.fill('#f_amt','200');await b.p.locator('#fm button[type=submit]').click();
 await b.p.waitForSelector('#ov',{state:'hidden'});
 await a.p.evaluate(()=>auditDevice.setUnrelated());
 for (const [d,id] of [[a,'A'],[b,'B']])await d.p.evaluate(([base,id])=>auditDevice.connect(base,id),[base,id]);
 const order=first==='archive'?[a,b]:[b,a];
 for(const d of [...order,...order])expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 for(const d of order){
  const x=await d.p.evaluate(()=>auditDevice.get());
  expect(x.free).toBe(1000);expect(x.raw.accounts[0].name).toBe('Переименованная карта');expect(x.net).toBe(200);expect(x.raw.entries.filter(e=>e.type==='t')).toHaveLength(1);
  expect(x.notice).toContain('возвращён из архива');expect(x.raw.accounts.find(a=>a.id==='bank').archived).toBeFalsy();
 }
 expect(disk.main.accounts.find(a=>a.id==='bank').archived).toBeFalsy();
 await expect(a.p.getByText('возвращён из архива',{exact:false}).first()).toBeVisible();
 const stableRev=disk.rev;for(const d of order)await d.p.evaluate(()=>auditDevice.sync());expect(disk.rev).toBe(stableRev);
 const c=await device(browser,baseURL,disk,'C');
 await c.p.evaluate(base=>auditDevice.connect(base,'C'),base);
 expect((await c.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');await c.p.reload();
 expect((await c.p.evaluate(()=>auditDevice.get())).free).toBe(1000);
 await Promise.all([a.ctx.close(),b.ctx.close(),c.ctx.close()]);
});

test('native amounts, debt, split funding, balanced and historical/unknown archives',async({browser,baseURL})=>{
 const d=await device(browser,baseURL,{},'local');
 const result=await d.p.evaluate(()=>{
  let original=auditDevice.get().raw;
  function check(ac,entries){
   const b=structuredClone(original);Object.assign(b.accounts[1],ac);
   const archive=structuredClone(b),other=structuredClone(b);
   Object.assign(archive.accounts[1],{archived:true,archivedAt:'2027-01-02',upd:77});
   other.entries.push(...entries);const keep=JSON.stringify([b,archive,other]);
   const merged=auditDevice.merge(b,archive,other);
   if(JSON.stringify([b,archive,other])!==keep)throw Error('mutated input');
   return [!!merged.accounts[1].archived,merged.entries.length];
  }
  const transfer={id:'x',date:'2027-01-02',type:'t',amt:1,from:'a1',to:'bank',upd:21};
  return [check({},[]),check({type:'save',cur:'EUR'},[{...transfer,ta:0.01}]),
   check({type:'debt'},[{...transfer,from:'bank',to:'a1'}]),
   check({},[{id:'s',date:transfer.date,type:'e',amt:2,funding:[{acc:'bank',amt:1},{acc:'a1',amt:1}]}]),
   check({},[transfer,{...transfer,id:'y',from:'bank',to:'a1'}]),
   check({},[{...transfer,hist:true}]),check({unknownAccount:true},[transfer]),
   check({},[{...transfer,date:'2027-01-03'}])];
 });expect(result).toEqual([[true,0],[false,1],[false,1],[false,1],[true,2],[true,1],[true,1],[false,1]]);
 await d.ctx.close();
});

for(const mode of ['fresh','same','shadow-mask','metadata-fail','racing-write'])test('old hidden balance: '+mode,async({browser,baseURL})=>{
 const disk={rev:2,shadows:{}};const d=await device(browser,baseURL,disk,'fresh');
 const damaged=(await d.p.evaluate(()=>auditDevice.get())).raw;
 Object.assign(damaged.accounts[1],{archived:true,archivedAt:day,upd:100});
 damaged.entries.push({id:'moved',from:'a1',to:'bank',type:'t',amt:200,date:day,upd:111});
 disk.main=clone(damaged);
 if(mode==='shadow-mask'){
  const mask=clone(damaged);Object.assign(mask.accounts[1],{archived:false,archiveSyncNotice:true,upd:101});delete mask.accounts[1].archivedAt;
  disk.shadows['old-device']=mask;
 }
 if(mode==='racing-write')disk.race={...clone(damaged),entries:[...clone(damaged.entries),{id:'gift',type:'i',cat:'other',amt:5,date:day,acc:'a1',upd:155}]};
 const empty={...clone(fixture),accounts:[{name:'Основная карта',id:'a1',type:'main',start:0}]};
 await d.p.evaluate(([s,mode])=>{auditDevice.seed(s);auditDevice.connect(mode==='same'?auditDevice.get().raw:null,'old',mode==='same'?'2':'');
   if(mode==='metadata-fail')auditDevice.failMeta()},[mode==='same'?damaged:empty,mode]);
 let status=await d.p.evaluate(()=>auditDevice.sync());
 if(mode==='metadata-fail'){
  expect(status.st).toBe('err');
  const fail=await d.p.evaluate(()=>auditDevice.meta());expect(fail.meta.mod||'').toBe('');expect(fail.meta.sent).toBe(10);expect(fail.meta.chg).toBe(13);
  expect(fail.base).toBeUndefined();expect(disk.rev).toBe(2);expect(disk.main.accounts[1].archived).toBe(true);
  await d.p.evaluate(()=>undoFail());await d.p.reload();
  // No prior authenticated checkpoint exists. Keep the normal first-pairing
  // confirmation when local-only history differs; never resolve it by overwriting silently.
  const retry=d.p.evaluate(()=>auditDevice.sync());
  await d.p.getByRole('button',{name:'Оставить эти',exact:true}).waitFor();
  // Startup triggers its own pull (600 ms) during the open first-pairing confirmation.
  await expect.poll(()=>d.p.evaluate(()=>auditDevice.queued())).toBe(true);
  await d.p.getByRole('button',{name:'Оставить эти',exact:true}).click();
  status=await retry;

 }
 if(mode==='racing-write'&&status.st==='wait'){
   await expect.poll(async()=>{return (await d.p.evaluate(()=>auditDevice.get())).st}).toBe('ok');
 }else expect(status.st).toBe('ok');
 const promised=mode==='racing-write'?1005:1000;
 expect((await d.p.evaluate(()=>auditDevice.get())).free).toBe(promised);
 expect(disk.main.accounts[1].archived).toBeFalsy();expect(disk.main.entries.filter(x=>x.id==='moved')).toHaveLength(1);
 if(mode==='racing-write')expect(disk.main.entries.find(x=>x.id==='gift')?.amt).toBe(5);
 const stable=disk.rev;await d.p.reload();expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 expect(disk.rev).toBe(stable);const ok=await d.p.evaluate(()=>auditDevice.meta());expect(ok.dirty).toBe(false);expect(ok.base.accounts[1].archived).toBeFalsy();
 // Cash was moved back, then the user deliberately archives again; an old shadow must not resurrect the warning.
 if(mode==='fresh'){
  const stale=clone(disk.main);
  await d.p.locator('.tabs .plus').click();await d.p.locator('[data-a=stype][data-v=t]').click();
  await d.p.selectOption('#f_from','bank');await d.p.selectOption('#f_to','a1');
  await d.p.fill('#f_amt','200');await d.p.locator('#fm button[type=submit]').click();await d.p.waitForSelector('#ov',{state:'hidden'});
  await d.p.locator('[data-a=walletCards]').click();await d.p.locator('.hero .hcard',{hasText:'Вторая карта'}).click();
  await d.p.locator('#ov [data-a=editAcc]').click();await d.p.locator('#ov [data-a=askDel]').click();await d.p.locator('#ov [data-a=delAcc]').click();
  await d.p.waitForSelector('#ov',{state:'hidden'});disk.shadows['old-device']=stale;
  expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
  expect(disk.main.accounts[1].archived).toBe(true);expect(disk.main.accounts[1].archiveSyncNotice).toBeFalsy();
  await d.p.reload();expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
  const x=await d.p.evaluate(()=>auditDevice.get());expect(x.notice).not.toContain('возвращён из архива');expect(x.free).toBe(1000);
 }
 await d.ctx.close();
});

for(const mode of ['unchanged','restore-fail','sync-fail'])test('sync while restoring plan history: '+mode,async({browser,baseURL})=>{
 const disk={rev:1,shadows:{}};const d=await device(browser,baseURL,disk,'B');
 const base=(await d.p.evaluate(()=>auditDevice.get())).raw;
 base.entries=[{id:'moved',from:'a1',to:'bank',type:'t',amt:200,date:day,upd:111}];
 disk.main=clone(base);
 await d.p.evaluate(b=>{auditDevice.seed(b);auditDevice.connect(b,'B')},base);
 expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 disk.rev++;Object.assign(disk.main.accounts[1],{archived:true,archivedAt:day,upd:100});disk.main.accounts[0].name='Переименованная карта';disk.main.accounts[0].upd=112;
 await d.p.evaluate(fail=>auditDevice.holdRestore(fail),mode==='restore-fail');
 const beforePulls=await d.p.evaluate(()=>auditDevice.pulls());
 await d.p.evaluate(()=>{window.syncReturned=false;window.tapDone=Promise.all([auditDevice.sync(),auditDevice.sync(),auditDevice.sync()]).then(v=>{window.syncReturned=true;return v})});
 const whileHeld=await d.p.evaluate(()=>({returned:window.syncReturned,st:auditDevice.get().st}));
 if(mode==='sync-fail')disk.offline=true;
 await d.p.evaluate(()=>resumeRestore());await d.p.evaluate(()=>tapDone);
 expect(await d.p.evaluate(()=>auditDevice.pulls())).toBe(beforePulls+1);
 expect(whileHeld.returned).toBe(false);expect(whileHeld.st).toBe('wait');
 if(mode==='sync-fail'){
  expect((await d.p.evaluate(()=>auditDevice.get())).st).toBe('err');
  expect((await d.p.evaluate(()=>auditDevice.meta())).meta.mod).toBe('1');disk.offline=false;
  await d.p.reload();expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 }
 const x=await d.p.evaluate(()=>auditDevice.get());expect(x.st).toBe('ok');expect(x.raw.accounts[0].name).toBe('Переименованная карта');expect(x.free).toBe(1000);expect(x.net).toBe(200);
 expect(disk.main.accounts[1].archived).toBeFalsy();await d.ctx.close();
});

for(const fail of [false,true])test('manual pull while ordinary sync is busy, '+(fail?'network error and reload':'coalesces until follow-up completes'),async({browser,baseURL})=>{
 const disk={rev:1,shadows:{}};const d=await device(browser,baseURL,disk,'A');
 const base=(await d.p.evaluate(()=>auditDevice.get())).raw;disk.main=clone(base);
 await d.p.evaluate(b=>auditDevice.connect(b,'A'),base);
 expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 await d.p.evaluate(()=>auditDevice.holdSync());
 const before=await d.p.evaluate(()=>auditDevice.pulls());
 await d.p.evaluate(()=>{window.syncReturned=false;window.donePull=Promise.all([auditDevice.sync(),auditDevice.sync(),auditDevice.sync()]).then(result=>{window.syncReturned=true;return result})});
 expect(await d.p.evaluate(()=>window.syncReturned)).toBe(false);expect(await d.p.evaluate(()=>auditDevice.queued())).toBe(true);
 disk.rev++;disk.main.entries.push({id:'moved',from:'a1',to:'bank',type:'t',amt:200,date:day,upd:111});
 disk.offline=fail;
 await d.p.evaluate(()=>releaseSync());
 const result=await d.p.evaluate(()=>donePull);expect(result.map(r=>r.st)).toEqual(Array(3).fill(fail?'err':'ok'));
 expect(await d.p.evaluate(()=>auditDevice.pulls())).toBe(before+1);
 disk.offline=false;
 await d.p.reload();expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 const x=await d.p.evaluate(()=>auditDevice.get());expect(x.free).toBe(1000);expect(x.net).toBe(200);expect(x.raw.entries.filter(e=>e.id==='moved')).toHaveLength(1);
 expect(disk.main.entries.filter(e=>e.id==='moved')).toHaveLength(1);await d.ctx.close();
});

for(const mode of ['disconnected','corrupt','expired'])test('manual pull terminates honestly while history lock is held: '+mode,async({browser,baseURL})=>{
 const disk={rev:1,shadows:{}};const d=await device(browser,baseURL,disk,'A');
 const base=(await d.p.evaluate(()=>auditDevice.get())).raw;base.entries=[{id:'moved',from:'a1',to:'bank',type:'t',amt:200,date:day,upd:111}];disk.main=clone(base);
 await d.p.evaluate(b=>{auditDevice.seed(b);auditDevice.connect(b,'A')},base);
 expect((await d.p.evaluate(()=>auditDevice.sync())).st).toBe('ok');
 await d.p.evaluate(()=>auditDevice.holdRestore(false));
 await d.p.evaluate(mode=>{auditDevice.terminal(mode);window.terminalResult=null;window.terminalPull=auditDevice.sync().then(r=>window.terminalResult=r.st)},mode);
 try{await expect.poll(()=>d.p.evaluate(()=>window.terminalResult),{timeout:1000}).toBe(mode==='expired'?'exp':'off')}
 finally{await d.p.evaluate(()=>resumeRestore());await d.ctx.close()}
});
