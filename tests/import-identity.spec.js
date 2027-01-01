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

test('table identity includes account, currency and direction, counts not row positions',async({page})=>{
  const got=await probe(page,seed=>{
    T='2027-01-15';S=migrate(seed);S.demo=false;S.accounts.push({id:'a2',type:'main',start:5000,name:'Другая'});
    function sheet(rows,acc='a1',cur='RUB'){
      sh={xl:true,hi:0,si:0,map:{date:0,amt:1,note:2,cat:3,type:4,cur:5,debit:-1,credit:-1},sheets:[{rows:[[],...rows]}],order:'dmy',acc,ccy:cur};xlNext();
      return sh.rows.map(r=>({key:r.key,state:r.state,checked:r.checked}));
    }
    const cafe=['10.01.2027','100','CAFE','Кафе','расход','RUB'],arr=[cafe,cafe];
    const before=balance(),first=sheet(arr);bkAdd();const bal=balance();
    const overlap=sheet([['01.01.2027','200','APTEKA','Аптека','расход','RUB'],...arr]);
    const second=sheet(arr,'a2');
    const currency=sheet([cafe.map((x,i)=>i===5?'EUR':x)]);
    const direction=sheet([cafe.map((x,i)=>i===4?'доход':x)]);
    return {before,bal,first,overlap,second,currency,direction,hist:S.entries.every(e=>e.hist)};
  },base());
  expect(got.bal).toBe(got.before);expect(got.hist).toBe(true);
  expect(new Set(got.first.map(x=>x.key)).size).toBe(2);
  expect(got.overlap.filter(x=>x.state==='loaded').length).toBe(2);
  for(const rows of [got.second,got.currency,got.direction])expect(rows.every(x=>x.state!=='loaded')).toBe(true);
});
test('PDF confirmed distinct IDs are visible even when same-amount hold was imported; parser preserves sign/year', async({page})=>{
  const got=await probe(page,seed=>{
    T='2027-01-15';S=migrate(seed);S.demo=false;
    const items=[{p:1,x:10,y:30,s:'10.01.2027'},{p:1,x:100,y:30,s:'AUTH001'},{p:1,x:200,y:30,s:'Операция по карте, дата совершения операции: 10.01.2027 место совершения операции: CAFE'},{p:1,x:520,y:30,s:'−100,00 RUR'}];
    const parsed=BK.alfa(items)[0];
    const op=(key,merchant,hold=false)=>({key,hold,date:'2027-01-10',amt:100,dir:'out',bank:'alfa',kind:'buy',desc:merchant,merchant});
    S.entries=[{id:'bk_h',hist:true,hold:true,bank:'alfa',amt:100,type:'e',date:'2027-01-10',note:'CAFE',acc:'a1',cat:'cafe'}];
    sh={bk:true,manualCat:{},ops:[op('c','CAFE'),op('p','APTEKA')].map(op=>({op,owner:''})),banks:['alfa']};bkReclass();bkSheet();
    const states=sh.rows.map(r=>[r.key,r.state,r.checked]);const before=balance();bkAdd();
    return {parsed,states,count:S.entries.length,before,after:balance()};
  },base());
  expect(got.parsed.dir).toBe('out');expect(got.parsed.amt).toBe(100);expect(got.parsed.date).toBe('2027-01-10');
  expect(got.states).toEqual([['c','manual',false],['p','',true]]);
  expect(got.count).toBe(2);expect(got.before).toBe(got.after);
});
test('JSON import duplicate IDs preflight rejects conflict before writes',async({page})=>{
 const got=await probe(page,()=>{let e={id:'a',amt:100,date:'2027-01-01',type:'e',note:'CAFE'},error='';
 try{dedupeTextRows([e,{...e,amt:200}])}catch(e){error=e.message}
 return [dedupeTextRows([e,{...e},{...e,id:'b'}]).length,error]});
 expect(got).toEqual([2,'duplicate-text-id']);
});
test('legacy table row keys match only their original account, direction and currency',async({page})=>{
  const got=await probe(page,seed=>{
    T='2027-01-15';S=migrate(seed);S.demo=false;S.accounts.push({id:'a2',type:'main',start:5000,name:'Другая'});
    const legacy='xl_2027-01-10_100.00_'+hsh('cafe|Кафе');
    S.entries=[{id:'bk_'+legacy,hist:true,bank:'Таблица',type:'e',amt:100,date:'2027-01-10',note:'Cafe',acc:'a1',cat:'cafe'}];
    function run(acc,cur,dir){const cafe=['10.01.2027','100','CAFE','Кафе',dir,cur];
      sh={xl:true,hi:0,si:0,map:{date:0,amt:1,note:2,cat:3,type:4,cur:5,debit:-1,credit:-1},sheets:[{rows:[[],cafe,cafe]}],order:'dmy',acc,ccy:cur};xlNext();
      return sh.rows.filter(r=>r.state==='loaded').length;
    }
    return [run('a1','RUB','расход'),run('a2','RUB','расход'),run('a1','EUR','расход'),run('a1','RUB','доход')];
  },base());expect(got).toEqual([1,0,0,0]);
});
test('text import actual action stores identical ID once and rejects conflicting batch atomically',async({page})=>{
 const got=await probe(page,async seed=>{
   T='2027-01-15';S=migrate(seed);S.demo=false;let r={id:'a',amt:100,date:'2027-01-01',type:'e',note:'CAFE'};
   async function load(rows){openSheet('<textarea id="s_add"></textarea><p id="s_amsg"></p><button data-a="addRecs" id="test_go">Добавить</button>');document.getElementById('s_add').value=JSON.stringify(rows);document.getElementById('test_go').click();await new Promise(r=>setTimeout(r,80));return S.entries.map(e=>[e.id,e.amt,e.hist]);}
   const before=balance(),one=await load([r,{...r}]),two=await load([{...r,id:'b'},{...r,id:'b',amt:300}]);return [one,two,before,balance()];
 },base());expect(got).toEqual([[['a',100,true]],[['a',100,true]],10000,10000]);
});
test('synthetic PDF through real PDF.js, detection, preview and save keeps separate bank IDs',async({page})=>{
  const got=await probe(page,async ({seed,pdf})=>{
    T='2027-01-15';S=migrate(seed);S.demo=false;
    const bytes=Uint8Array.from(atob(pdf),c=>c.charCodeAt(0)),file=new File([bytes],'synthetic.pdf',{type:'application/pdf'});
    bkStart([file]);
    for(let i=0;i<60&&!(sh&&sh.bk);i++)await new Promise(r=>setTimeout(r,50));
    if(!sh||!sh.bk)throw Error('PDF extraction failed');
    const rows=sh.rows.map(r=>[r.key,r.date,r.amt,r.type,r.checked]);
    const old=balance();bkAdd();return [rows,old,balance(),S.entries.length];
  },{seed:base(),pdf:SYNTHETIC_PDF});
  expect(got).toEqual([[['alfa_SYNTH01','2027-01-10',100,'e',true],['alfa_SYNTH02','2027-01-10',100,'e',true]],10000,10000,2]);
});

// Generated synthetic PDF only, no personal/bank statement data.
const SYNTHETIC_PDF = require('fs').readFileSync(require('path').join(__dirname,'fixtures/import-synthetic-alfa.pdf')).toString('base64');
