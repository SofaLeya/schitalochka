const {test, expect} = require('@playwright/test');
async function open(page){
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response=await route.fetch(), html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('test injection marker missing');
    const setup=()=>{
      T='2026-12-09';S.cur='RUB';S.demo=false;S.simple=false;S.setup=1;S.onb=1;
      S.planFrom=T;S.rare=[];S.recur=[];S.carry=[];S.ruleZero={};S.payoutPrefs={};S.payAllSave={};S.skips=[];
      S.entries=[{id:'p',date:'2026-11-15',type:'e',amt:950,cat:'other',rid:'keep',acc:'s'}];
      S.accounts=[{id:'m',type:'main',start:50000,name:'Карта'},{id:'s',type:'save',start:1900,name:'Сервисы'}];
      S.incomes=[{id:'income',name:'Первая выплата',day:10,amt:22000,acc:'m'}];
      S.rules=[{id:'u',acc:'s',day:10,amt:1000}];S.potPlans={};
    };
    await route.fulfill({response,body:html.replace(marker,'window.scheduleSetup='+setup+';window.scheduleEval=(f)=>eval(f)();\n'+marker)});
  });
  await page.goto('/index.html');
  await run(page,()=>scheduleSetup());
}
function run(page,f){return page.evaluate(js=>scheduleEval(js),'('+f.toString()+')')}
function payload(){return {app:'schitalochka-bill-schedule',v:1,currency:'RUB',payments:[
  {name:'Домашний интернет',aliases:['Интернет'],account:'Сервисы',amount:975,repeat:{first:'2026-12-17',n:1,unit:'month'}}
]}}
function upload(page,o=payload()){
  return page.locator('#pl_file').setInputFiles({name:'schedule.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(o))});
}
const getState=page=>run(page,()=>JSON.stringify([S.accounts,S.incomes,S.rules,S.potPlans,S.entries,S.planPhase,S.recur]));
const dlg=page=>page.locator('.dlg[role=dialog]');
test('file import is opt-in, leaves unrelated data in place, and repeated imports do not duplicate',async({page})=>{
  await open(page);
  await run(page,()=>{S.recur=[{id:'other',name:'Домен',amt:400,day:19,acc:'s',cat:'other'}]});
  const before=await getState(page);
  await upload(page);
  await expect(dlg(page)).toContainText('Домашний интернет · из «Сервисы»');
  await expect(dlg(page)).toContainText('17 декабря');
  expect(await getState(page)).toBe(before);
  await dlg(page).getByRole('button',{name:'Отмена'}).click();
  expect(await getState(page)).toBe(before);
  await upload(page);
  await dlg(page).getByRole('button',{name:'Сохранить расписание'}).click();
  await expect(page.locator('.plan-bills')).toContainText('Домашний интернет');
  const after=await getState(page),a=JSON.parse(after),b=JSON.parse(before);
  expect(a.slice(0,6)).toEqual(b.slice(0,6));
  expect(a[6]).toEqual([b[6][0],expect.objectContaining({name:'Домашний интернет',acc:'s',amt:975})]);
  expect(await run(page,()=>['2026-11','2026-12','2027-01'].map(m=>recurOccurrences(S.recur[1],m).map(r=>r.recurOn)))).toEqual([[],['2026-12-17'],['2027-01-17']]);
  await upload(page);
  await expect(dlg(page)).toHaveCount(0);
  expect(await getState(page)).toBe(after);
});

test('updates a matching schedule in place and retains past facts',async({page})=>{
  await open(page);
  await run(page,()=>{S.recur=[{id:'keep',name:'Интернет',amt:950,day:15,acc:'s',cat:'other'}]});
  await upload(page);
  await expect(dlg(page)).toContainText('Было: Интернет');
  await dlg(page).getByRole('button',{name:'Сохранить расписание'}).click();
  const actual=await run(page,()=>({rows:S.recur,entry:S.entries[0],
    old:recurOccurrences(S.recur[0],'2026-11'),next:recurOccurrences(S.recur[0],'2026-12')}));
  expect(actual.rows).toHaveLength(1);
  expect(actual.rows[0]).toMatchObject({name:'Домашний интернет',id:'keep',amt:975});
  expect(actual.entry).toMatchObject({rid:'keep',amt:950,date:'2026-11-15'});
  expect(actual.old).toEqual([expect.objectContaining({legacyOcc:true,id:'keep'})]);
  expect(actual.next).toEqual([expect.objectContaining({recurOn:'2026-12-17'})]);
});

test('refuses another account or missing pot without a partial update',async({page})=>{
  await open(page);
  await run(page,()=>{S.recur=[{id:'different',name:'Интернет',amt:950,day:15,acc:'m',cat:'other'}]});
  const before=await getState(page);
  await upload(page);
  await expect(page.getByText('Не удалось загрузить файл:',{exact:false}).first()).toContainText('другой счёт');
  expect(await getState(page)).toBe(before);
  const x=payload();
  x.payments.push({...x.payments[0],name:'Домен',aliases:[],account:'Неизвестный'});
  await run(page,()=>{S.recur=[]});
  const empty=await getState(page);
  await upload(page,x);
  await expect(page.getByText('Не удалось загрузить файл:',{exact:false}).first()).toContainText('Неизвестный');
  expect(await getState(page)).toBe(empty);
});
