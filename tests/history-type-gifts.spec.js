const {test,expect}=require('@playwright/test');
const storageKey='podkopka-v1';
const data=[
 {id:'give',type:'e',cat:'gift',amt:1500,date:'2026-12-01',note:'Коробка',acc:'m'},
 {id:'get',type:'i',cat:'gift_in',amt:3000,date:'2026-12-02',note:'День рождения',acc:'m'},
 {id:'get-other',type:'i',cat:'gift_in',amt:4000,date:'2026-12-03',note:'Перевод родственника',acc:'card'},
 {id:'get-small',type:'i',cat:'gift_in',amt:200,date:'2026-12-03',note:'Мелочь',acc:'m'},
 {id:'get-old',type:'i',cat:'gift_in',amt:6000,date:'2026-11-30',acc:'m'},
 {id:'food',type:'e',cat:'prod',amt:1500,date:'2026-12-02',acc:'m',note:'Продукты'},
 {id:'salary',type:'i',cat:'salary',amt:7000,date:'2026-12-03',acc:'m'},
 {id:'move',type:'t',amt:1000,date:'2026-12-04',from:'m',to:'card'},
 {id:'custom',type:'i',cat:'c_in',amt:800,date:'2026-12-05',acc:'m'},
];
async function open(page,width,ccats=[{id:'c_in',name:'Донаты',inc:true}]){
 await page.setViewportSize({width,height:width===320?600:740});
 await page.clock.setFixedTime(new Date(2026,11,13,12));
 await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 await page.route('**/index.html',async route=>{
  const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
  if(!html.includes(marker))throw Error('missing test marker');
  await route.fulfill({response,body:html.replace(marker,'window.giftImportAliases=()=>[xlCat("Подарки","e"),xlCat("Подарок","i"),xlCat("Подарки другим","e"),xlCat("Подарки мне","i"),newCat("Подарок",true),newCat("Подарки",false)];\n'+marker)});
 });
 await page.addInitScript(({data,storageKey,ccats})=>{
  if(localStorage.getItem(storageKey))return;
  localStorage.setItem(storageKey,JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cardsOn:true,cur:'RUB',dayLimit:2000,accounts:[{id:'m',name:'Карта 1',type:'main',start:10000,live:true,planSpend:true},{id:'card',name:'Карта 2',type:'other',start:5000,live:true,planSpend:true}],entries:data,ccats,rules:[],recur:[],incomes:[],rare:[]}));
 },{data,storageKey,ccats});
 await page.goto('/index.html');
}
const row=(p,id)=>p.locator('#hlist [data-id="'+id+'"]');
const chip=(p,id)=>p.locator('#hlist [data-a=hRm][data-v='+id+']');
const switchTo=(p,t)=>p.locator('[data-a=hf][data-v='+t+']').click();
async function filter(p,k){await p.locator('[data-a=hFilt]').click();await p.locator('#ov details[data-k='+k+'] summary').click()}
async function expand(p,k){await p.locator('#ov details[data-k='+k+'] summary').click()}
const apply=p=>p.locator('#ov [data-a=hApply]').click();
async function analysis(p,id){await p.locator('#tabs [data-v=an]').click();await p.locator('[data-a=analysisSection][data-v=categories]').click();await p.locator('[data-a=catHist][data-v='+id+']').click()}
for(const width of [320,390])test('gift direction, compatible filters, totals and no entry changes '+width,async({page})=>{
 await open(page,width);
 await analysis(page,'gift');
 await expect(chip(page,'c')).toContainText('Подарки другим');
 await expect(row(page,'give')).toBeVisible();
 await expect(row(page,'get')).toHaveCount(0);
 await filter(page,'acc');await page.selectOption('#h_acc','m');await expand(page,'a');await page.selectOption('#h_a','gt2000');
 await apply(page);
 await expect(row(page,'give')).toHaveCount(0);
 await switchTo(page,'i');
 await expect(chip(page,'c')).toContainText('Подарки мне');
 for(const k of ['per','acc','a'])await expect(chip(page,k)).toBeVisible();
 await expect(row(page,'get')).toBeVisible();
 await expect(page.locator('#hlist')).toContainText('поступления 3 000 ₽');
 for(const id of ['get-other','get-small','get-old','give','salary','move'])await expect(row(page,id)).toHaveCount(0);
 await filter(page,'c');await expect(page.locator('#h_c')).toHaveValue('gift_in');
 await expect(page.locator('#h_c option[value=gift]')).toHaveCount(0);
 await expect(page.locator('#h_c option[value=c_in]')).toHaveCount(1);await apply(page);
 await chip(page,'a').click();await switchTo(page,'e');
 await expect(chip(page,'c')).toContainText('Подарки другим');
 await expect(row(page,'give')).toBeVisible();await expect(row(page,'get')).toHaveCount(0);
 await filter(page,'c');await expect(page.locator('#h_c option[value=gift_in]')).toHaveCount(0);await page.selectOption('#h_c','prod');await apply(page);
 await switchTo(page,'i');await expect(chip(page,'c')).toHaveCount(0);await expect(row(page,'salary')).toBeVisible();
 await filter(page,'c');await page.selectOption('#h_c','c_in');await apply(page);await expect(row(page,'custom')).toBeVisible();
 await switchTo(page,'t');await expect(chip(page,'c')).toHaveCount(0);await expect(row(page,'move')).toBeVisible();
 await expect(chip(page,'per')).toBeVisible();await expect(chip(page,'acc')).toBeVisible();
 await filter(page,'c');await expect(page.locator('#h_c option')).toHaveCount(2);await apply(page);
 await switchTo(page,'all');await filter(page,'c');await expect(page.locator('#h_c option[value=gift]')).toHaveText('Подарки другим');await expect(page.locator('#h_c option[value=gift_in]')).toHaveText('Подарки мне (доход)');await page.selectOption('#h_c','gift_in');await apply(page);
 await expect(row(page,'get')).toBeVisible();await expect(row(page,'give')).toHaveCount(0);
 await page.locator('#h_q').fill('Подарок');await expect(row(page,'get')).toBeVisible();
 expect(await page.evaluate(()=>window.giftImportAliases())).toEqual(['gift','gift_in','gift','gift_in','gift_in','gift']);
 const actual=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);
 expect(actual.entries.map(e=>[e.id,e.type,e.cat,e.amt])).toEqual(data.map(e=>[e.id,e.type,e.cat,e.amt]));
 expect(actual.ccats).toHaveLength(1);
});

for(const width of [320,390])test('русский порядок категорий и сохранение выбора '+width,async({page})=>{
 const custom=[
  {id:'c_last',name:'Яхта'},{id:'c_in',name:'Донаты',inc:true},
  {id:'c_first',name:'Абонемент'},{id:'c_tree',name:'Ёлка',inc:true},
  {id:'c_between',name:'Подарки коллегам'}
 ];
 await open(page,width,custom);
 await page.locator('.tabs [data-v=hist]').click();
 for(const [type,selected] of [['all','gift_in'],['e','c_first'],['i','c_in']]){
  await switchTo(page,type);
  await filter(page,'c');
  const choices=await page.locator('#h_c option').evaluateAll(opts=>opts.map(o=>[o.value,o.text]));
  expect(choices.shift()).toEqual(['','Все']);
  const names=new Map(choices);
  for(const c of custom){
   const visible=type==='all'||(type==='i')===!!c.inc;
   expect(names.get(c.id)).toBe(visible?c.name+(type==='all'&&c.inc?' (доход)':''):undefined);
  }
  expect(names.has('gift')).toBe(type!=='i');
  expect(names.has('gift_in')).toBe(type!=='e');
  if(type==='all'){
   const start=choices.findIndex(([id])=>id==='gift');
   expect(choices.slice(start,start+2)).toEqual([['gift','Подарки другим'],['gift_in','Подарки мне (доход)']]);
   choices.splice(start+1,1);
  }
  const labels=choices.map(([,label])=>label);
  expect(labels).toEqual([...labels].sort((a,b)=>a.localeCompare(b,'ru')));
  await page.selectOption('#h_c',selected);
  await apply(page);
  await filter(page,'c');
  await expect(page.locator('#h_c')).toHaveValue(selected);
  await apply(page);
  if(type==='i')await expect(row(page,'custom')).toBeVisible();
 }
});
