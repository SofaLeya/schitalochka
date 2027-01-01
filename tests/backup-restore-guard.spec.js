const {test, expect}=require('@playwright/test');
const KEY='podkopka-v1';
const configured={v:1,simple:false,demo:false,onb:1,setup:1,seenVer:'test',accounts:[
 {id:'a1',type:'main',name:'Card',start:70000},{id:'pot',type:'save',name:'Pot',start:5000}
],entries:[],incomes:[{id:'salary',name:'Salary',day:10,amt:50000}],recur:[],rules:[{id:'rule',acc:'pot',day:10,amt:3000}]};
const legacy={v:1,start:10000,entries:[{id:'tea',type:'e',cat:'cafe',amt:100,date:'2026-01-01'}],recur:[],incomes:[],demo:false,onb:1,setup:1};
async function boot(page){
 await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 await page.route('**/index.html*',async r=>{
   const res=await r.fetch(),text=await res.text(),marker='})();\n/* Новая версия на сайте:';
   if(!text.includes(marker))throw Error('marker');
   await r.fulfill({response:res,body:text.replace(marker,`window.QA={
     actual:()=>({entries:S.entries,accounts:S.accounts,balance:balance(),rules:S.rules,incomes:S.incomes}),
     native:id=>accBalN(accById(id)),
     extra:e=>S.entries.push(e),
     captureLevelNotice:()=>{let set=window.setTimeout,callback;S.g2L=0;
       window.setTimeout=function(fn,ms){if(ms===300){callback=fn;return 0}return set.apply(this,arguments)};
       try{progCard()}finally{window.setTimeout=set}
       if(!callback)throw Error('level announcement not scheduled');
       window.fireLevelNotice=callback;
     },
     snapshots:()=>updateSnapStore('readonly',null,'before-restore'),
     restore:o=>applyBackup(o,{confirmed:true}),
     failSnapshot:()=>{window.originalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){if(key==='before-restore')throw Error('quota');return window.originalPut.apply(this,arguments)}},
     resume:()=>{IDBObjectStore.prototype.put=window.originalPut},
     race:()=>{const old=restoreCheckpoint;restoreCheckpoint=async raw=>{await old(raw);let st=JSON.parse(localStorage.getItem(KEY));st.accounts[0].start=77777;localStorage.setItem(KEY,JSON.stringify(st))}}
   };\n`+marker)});
 });
 await page.addInitScript(({key,profile})=>{if(!sessionStorage.started){localStorage.setItem(key,JSON.stringify(profile));sessionStorage.started='1'}},{key:KEY,profile:configured});
 await page.goto('/index.html');
 await page.waitForFunction(()=>window.QA);
}
async function backupPage(page){
 await page.evaluate(()=>{document.querySelector('[data-a=settings]').click();document.querySelector('[data-a=settingsPage][data-v=backup]').click()});
}
test('incomplete file and invalid text rejected; configured ledger untouched',async({page})=>{
 await boot(page);await backupPage(page);
 const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);
 await page.locator('#s_file').setInputFiles({name:'incomplete.json',mimeType:'application/json',buffer:Buffer.from('{"entries":[]}')});
 await expect(page.getByText('Неполная или повреждённая копия.',{exact:false})).toBeVisible();
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 await page.evaluate(o=>{document.querySelector('#s_in').value=JSON.stringify(o);document.querySelector('[data-a=restore]').click()}, {...configured,entries:[null]});
 await expect(page.getByText('Неполная или повреждённая копия.',{exact:false})).toBeVisible();
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
});
test('delayed level announcement cannot hide the backup rejection',async({page})=>{
 await boot(page);await page.evaluate(()=>QA.captureLevelNotice());await backupPage(page);
 const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);
 await page.locator('#s_file').setInputFiles({name:'incomplete.json',mimeType:'application/json',buffer:Buffer.from('{"entries":[]}')});
 const warning=page.getByText('Неполная или повреждённая копия.',{exact:false});
 await expect(warning).toBeVisible();
 await page.evaluate(()=>fireLevelNotice());
 await expect(warning).toBeVisible();
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 // The queued notice is shown after the error has had its usual display time.
 await expect(page.getByText('Новый уровень:',{exact:false})).toBeVisible();
});
test('legacy file restores; verified snapshot of no-entry profile can recover exact balance after reload',async({page})=>{
 await boot(page);await backupPage(page);
 await page.locator('#s_file').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
 await page.getByRole('button',{name:'Восстановить',exact:true}).last().click();
 await expect.poll(()=>page.evaluate(()=>QA.actual().balance)).toBe(9900);
 const snapshots=await page.evaluate(()=>QA.snapshots());expect(JSON.parse(snapshots[0].raw).accounts[0].start).toBe(70000);
 await page.reload();await page.waitForFunction(()=>window.QA);
 expect(await page.evaluate(()=>QA.actual().balance)).toBe(9900);
 await backupPage(page);
 await page.locator('[data-a=restoreSnapBack]').first().evaluate(e=>e.click());
 await page.locator('.dlg .yes').click();
 await expect.poll(()=>page.evaluate(()=>QA.actual().balance)).toBe(70000);
 expect(await page.evaluate(()=>QA.actual().entries.length)).toBe(0);
 await page.reload();expect(await page.evaluate(()=>QA.actual().accounts.length)).toBe(2);
});
test('failed snapshot blocks restore; retry succeeds; stale storage aborts',async({page})=>{
 await boot(page);const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);
 await page.evaluate(()=>QA.failSnapshot());
 expect(await page.evaluate(o=>QA.restore(o),legacy)).toBe(false);
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 await page.evaluate(()=>QA.resume());
 expect(await page.evaluate(o=>QA.restore(o),legacy)).toBe(true);
 await page.evaluate(()=>QA.race());
 expect(await page.evaluate(o=>QA.restore(o),legacy)).toBe(false);
 expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).accounts[0].start,KEY)).toBe(77777);
});

test('profile write refusal preserves bytes, verified checkpoint and retry',async({page})=>{
 await boot(page);const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);
 await page.evaluate(k=>{
   window.originalSet=Storage.prototype.setItem;
   window.originalSet.call(localStorage,k+'-pre-sync','prior');
   Storage.prototype.setItem=function(key,value){if(this===localStorage&&key===k)throw new DOMException('quota','QuotaExceededError');return window.originalSet.call(this,key,value)}
 },KEY);
 expect(await page.evaluate(o=>QA.restore(o),legacy)).toBe(false);
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 expect(await page.evaluate(k=>localStorage.getItem(k+'-pre-sync'),KEY)).toBe('prior');
 expect(await page.evaluate(()=>QA.actual().balance)).toBe(70000);
 expect(JSON.parse((await page.evaluate(()=>QA.snapshots()))[0].raw).accounts[0].start).toBe(70000);
 await page.evaluate(()=>Storage.prototype.setItem=window.originalSet);
 expect(await page.evaluate(o=>QA.restore(o),legacy)).toBe(true);
 expect(await page.evaluate(()=>QA.actual().balance)).toBe(9900);
});

test('legacy zero bank history and funded expense without native values recover without shifting card balances',async({page})=>{
 await boot(page);
 const bank={id:'old-zero',type:'e',hist:true,bank:'alfa',cat:'cafe',acc:'a1',date:'2026-01-02',amt:0};
 const funded={id:'split',type:'e',cat:'cafe',acc:'a1',date:'2026-01-03',amt:100,funding:[{acc:'a1',amt:60},{acc:'pot',amt:40}]};
 const backup={...configured,entries:[bank,funded]};
 expect(await page.evaluate(o=>QA.restore(o),backup)).toBe(true);
 expect(await page.evaluate(()=>[QA.native('a1'),QA.native('pot')])).toEqual([69940,4960]);
 expect((await page.evaluate(()=>QA.actual().entries.find(e=>e.id==='split').funding)).map(p=>p.nat)).toEqual([60,40]);
 await page.reload();await page.waitForFunction(()=>window.QA);
 expect(await page.evaluate(()=>QA.actual().entries.find(e=>e.id==='old-zero').amt)).toBe(0);
});
test('invalid funding in imported or preserved entries rejects before checkpoint and balances stay untouched',async({page})=>{
 await boot(page);const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);
 const malformed={id:'bad',type:'e',cat:'cafe',acc:'a1',date:'2026-01-03',amt:100,funding:[{acc:'a1',amt:60},{acc:'pot',amt:30}]};
 expect(await page.evaluate(o=>QA.restore(o),{...configured,entries:[malformed]})).toBe(false);
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 expect(await page.evaluate(()=>QA.actual().balance)).toBe(70000);
 expect(await page.evaluate(()=>QA.snapshots())).toEqual([]);
 await page.evaluate(e=>QA.extra(e),malformed);
 const current=await page.evaluate(()=>JSON.stringify(QA.actual()));
 expect(await page.evaluate(o=>QA.restore(o),configured)).toBe(false);
 expect(await page.evaluate(()=>JSON.stringify(QA.actual()))).toBe(current);
 expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
});

test('старый подтверждённый снимок обновления без пустых списков плана открывается и восстанавливается',async({page})=>{
 await boot(page);
 const legacySnapshot={v:1,start:8500,accounts:[{id:'a1',type:'main',start:8500},{id:'pot',type:'save',start:2400}],demo:false,onb:1,setup:1,entries:[]};
 await page.evaluate(raw=>new Promise((resolve,reject)=>{
   const r=indexedDB.open('schitalochka-snaps',1);r.onerror=reject;r.onsuccess=()=>{
     const tx=r.result.transaction('kv','readwrite');tx.oncomplete=resolve;tx.onerror=reject;
     tx.objectStore('kv').put([{id:'oldsnap123',why:'update',t:1,d:'2026-01-01',raw,n:0,source:'old',target:'new'}],'before-update');
   }
 }),JSON.stringify(legacySnapshot));
 await page.reload();await page.waitForFunction(()=>window.QA);await backupPage(page);
 // Settings body is hidden until the section opens in the real UI.
 await page.getByRole('button',{name:'Автокопии и копии в Telegram'}).click();
 await page.getByText('Автокопии в браузере',{exact:true}).click();
 await page.locator('#browser-snap-list [data-a=updateSnapBack]').first().click();
 await expect(page.getByText('Восстановить копию?',{exact:true})).toBeVisible();
 await page.locator('.dlg .yes').click();
 await expect.poll(()=>page.evaluate(()=>QA.actual().balance)).toBe(8500);
 await page.reload();await page.waitForFunction(()=>window.QA);
 expect(await page.evaluate(()=>[QA.native('a1'),QA.native('pot'),QA.actual().incomes.length,QA.actual().rules.length])).toEqual([8500,2400,0,0]);
 expect((await page.evaluate(()=>QA.snapshots())).length).toBeGreaterThan(0);
});
